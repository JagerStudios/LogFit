import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLOUD, supabase } from '../lib/supabase';
import type { DayEntry, SportType } from './types';
import type { DayKey } from '../lib/date';

/**
 * Local-first sync. The phone's copy is the working copy; changes are queued as
 * "dirty" dates and pushed when online. Pulls fetch rows changed since the last pull.
 * Conflicts: a date with unpushed local edits keeps the local version.
 */

const KEY = 'logfit:sync:v1';
const PAGE = 1000;

interface SyncState {
  /** Account the local data belongs to. null = data logged before any sign-in. */
  owner: string | null;
  dirty: DayKey[];
  lastPulled: string | null;
}

interface StoreHooks {
  getEntries: () => Record<DayKey, DayEntry>;
  applyRemote: (upserts: DayEntry[], deletes: DayKey[]) => void;
  wipe: () => void;
}

let state: SyncState = { owner: null, dirty: [], lastPulled: null };
let loaded = false;
let userId: string | null = null;
let hooks: StoreHooks | null = null;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let pushing: Promise<void> | null = null;

const persist = () => AsyncStorage.setItem(KEY, JSON.stringify(state)).catch((e) => console.error('sync state save failed', e));

async function load() {
  if (loaded) return;
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) state = { ...state, ...JSON.parse(raw) };
  loaded = true;
}

export function bindStore(h: StoreHooks) {
  hooks = h;
}

/** Called by the store for every local change. */
export function markDirty(dates: DayKey[]) {
  if (!CLOUD || !dates.length) return;
  const set = new Set(state.dirty);
  dates.forEach((d) => set.add(d));
  state.dirty = [...set];
  persist();
  schedulePush();
}

function schedulePush(delay = 1500) {
  if (!userId) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    push().catch((e) => console.error('sync push failed', e));
  }, delay);
}

const toRow = (uid: string, date: DayKey, e: DayEntry | undefined) => ({
  user_id: uid,
  date,
  weight_kg: e?.weightKg ?? null,
  kcal: e?.kcal ?? null,
  steps: e?.steps ?? null,
  sport: e?.sport ?? null,
  sport_name: e?.sportName ?? null,
  sport_minutes: e?.sportMinutes ?? null,
  deleted: !e,
});

interface Row {
  date: string;
  weight_kg: number | string | null;
  kcal: number | null;
  steps: number | null;
  sport: string | null;
  sport_name: string | null;
  sport_minutes: number | null;
  deleted: boolean;
  updated_at: string;
}

export const fromRow = (r: Row): DayEntry => {
  const e: DayEntry = { date: r.date };
  if (r.weight_kg != null) e.weightKg = Number(r.weight_kg);
  if (r.kcal != null) e.kcal = r.kcal;
  if (r.steps != null) e.steps = r.steps;
  if (r.sport != null) e.sport = r.sport as SportType;
  if (r.sport_name) e.sportName = r.sport_name;
  if (r.sport_minutes != null) e.sportMinutes = r.sport_minutes;
  return e;
};

export async function push(): Promise<void> {
  if (pushing) return pushing;
  const uid = userId;
  if (!uid || !hooks || !state.dirty.length) return;
  pushing = (async () => {
    const batch = [...state.dirty];
    const entries = hooks!.getEntries();
    const { error } = await supabase.from('entries').upsert(batch.map((d) => toRow(uid, d, entries[d])), { onConflict: 'user_id,date' });
    if (error) throw error;
    // Keep dates that were edited again while the request was in flight.
    const sent = new Set(batch);
    const after = hooks!.getEntries();
    state.dirty = state.dirty.filter((d) => !sent.has(d) || JSON.stringify(after[d]) !== JSON.stringify(entries[d]));
    persist();
  })();
  try {
    await pushing;
  } finally {
    pushing = null;
  }
}

export async function pull(): Promise<void> {
  const uid = userId;
  if (!uid || !hooks) return;
  let since = state.lastPulled ?? '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await supabase
      .from('entries')
      .select('date, weight_kg, kcal, steps, sport, sport_name, sport_minutes, deleted, updated_at')
      .eq('user_id', uid)
      .gt('updated_at', since)
      .order('updated_at', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    if (!data.length) break;
    const dirty = new Set(state.dirty);
    const rows = (data as Row[]).filter((r) => !dirty.has(r.date));
    hooks.applyRemote(
      rows.filter((r) => !r.deleted).map(fromRow),
      rows.filter((r) => r.deleted).map((r) => r.date),
    );
    since = data[data.length - 1].updated_at;
    state.lastPulled = since;
    persist();
    if (data.length < PAGE) break;
  }
}

/** Starts syncing for a signed-in user. Local data from another account is wiped first. */
export async function startSync(uid: string) {
  if (!CLOUD || !hooks) return;
  await load();
  if (state.owner && state.owner !== uid) {
    hooks.wipe();
    state = { owner: uid, dirty: [], lastPulled: null };
  } else if (!state.owner) {
    // First sign-in on this phone: upload everything logged so far.
    state.owner = uid;
    state.dirty = Object.keys(hooks.getEntries());
  }
  persist();
  userId = uid;
  await syncNow();
}

export async function syncNow() {
  if (!userId) return;
  await push();
  await pull();
}

/** Pushes what's left, then forgets the account and local data. */
/** Stops syncing and clears local data. Pass upload: false when the account is being deleted. */
export async function stopSyncAndWipe({ upload = true }: { upload?: boolean } = {}) {
  if (pushTimer) clearTimeout(pushTimer);
  if (userId && upload) await push();
  userId = null;
  state = { owner: null, dirty: [], lastPulled: null };
  await AsyncStorage.removeItem(KEY);
  hooks?.wipe();
}

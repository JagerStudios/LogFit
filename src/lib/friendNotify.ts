import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { supabase } from './supabase';
import { loadAll } from '../data/storage';
import type { DayEntry, Settings } from '../data/types';
import { KG_PER_LB } from '../config';
import { addDays, dayLabel, toKey, type DayKey } from './date';
import { fmtInt } from './format';
import { t } from '../i18n';

/**
 * Friend notifications without a push server: a background job (Android WorkManager, at most
 * every 15 minutes and often less) asks Supabase what changed and shows local notifications.
 * It reads only what the app can already show (RLS: own + accepted friends), and needs no paid
 * service. Late by design; a friend's day still reads fine an hour later.
 */

export const FRIENDS_TASK = 'logfit-friends';
const STATE_KEY = 'logfit:friend-notif:v1';
const supported = Platform.OS === 'android' || Platform.OS === 'ios';
/** Notifications per day, all friends together, so a busy friend list stays a trickle. */
const DAILY_CAP = 6;
/** One notification per run; the rest wait for the next run. */
const PER_RUN = 2;
const QUIET_FROM = 23;
const QUIET_TO = 8;

type Kind = 'steps' | 'sport' | 'weight' | 'kcal';

interface State {
  /** Pending requests to me already announced. */
  requests: string[];
  /** Accepted friends already known (so a new acceptance is announced once). */
  friends: string[];
  /** `${liker}:${day}` of likes on my days already announced; missing in state saved before 1.6.8. */
  likes?: string[];
  /** `${friend}:${kind}` -> day it was announced. */
  sent: Record<string, DayKey>;
  day: DayKey;
  count: number;
}

async function loadState(): Promise<State | null> {
  const s = await AsyncStorage.getItem(STATE_KEY);
  return s ? (JSON.parse(s) as State) : null;
}

async function ensureChannel() {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('friends', { name: t.notif.friendsChannel, importance: Notifications.AndroidImportance.DEFAULT });
}

const handle = (u: string | null | undefined) => (u ? `@${u}` : t.notif.someone);

/** Text for one thing a friend did today, or null when it is not worth a notification. */
function message(kind: Kind, who: string, e: DayEntry, prevKg: number | null, s: Settings): string | null {
  switch (kind) {
    case 'steps':
      return e.steps != null && e.steps >= s.goals.stepsMin ? t.notif.friendSteps(who, fmtInt(e.steps)) : null;
    case 'sport':
      return e.sport === 'weights' || e.sport === 'other' ? t.notif.friendSport(who) : null;
    case 'kcal':
      return e.kcal != null && e.kcal > s.goals.kcalMax ? t.notif.friendKcal(who, fmtInt(e.kcal)) : null;
    case 'weight': {
      // Only losses: a gain is nobody's news.
      if (e.weightKg == null || prevKg == null) return null;
      const lb = s.weightUnit === 'lb';
      const d = (prevKg - e.weightKg) / (lb ? KG_PER_LB : 1);
      return d >= 0.1 ? t.notif.friendWeight(who, d.toFixed(1), lb) : null;
    }
  }
}

/** One check: what's new since last time. Safe to run often; the first run only takes a baseline. */
export async function checkFriends(): Promise<void> {
  if (!supported) return;
  const { settings } = await loadAll();
  if (!settings.friendNotifs) return;
  const { data: sess } = await supabase.auth.getSession();
  const me = sess.session?.user.id;
  if (!me) return;

  const now = new Date();
  const today = toKey(now);
  const prev = await loadState();
  const state: State = prev ? { ...prev, ...(prev.day === today ? {} : { day: today, count: 0 }) } : { requests: [], friends: [], sent: {}, day: today, count: 0 };
  // Drop announcements from earlier days.
  state.sent = Object.fromEntries(Object.entries(state.sent).filter(([, d]) => d === today));

  const { data: rows, error } = await supabase.from('friendships').select('requester, addressee, status');
  if (error) throw error;
  const fr = rows as { requester: string; addressee: string; status: 'pending' | 'accepted' }[];
  const incoming = fr.filter((r) => r.status === 'pending' && r.addressee === me).map((r) => r.requester);
  const friends = fr.filter((r) => r.status === 'accepted').map((r) => (r.requester === me ? r.addressee : r.requester));
  const acceptedMine = fr.filter((r) => r.status === 'accepted' && r.requester === me).map((r) => r.addressee);

  const entries: Record<string, DayEntry> = {};
  const prevKg: Record<string, number> = {};
  if (friends.length) {
    const { data: es, error: ee } = await supabase
      .from('entries')
      .select('user_id, date, weight_kg, kcal, steps, sport')
      .in('user_id', friends)
      .gte('date', toKey(addDays(now, -30)))
      .lte('date', today)
      .eq('deleted', false)
      .order('date', { ascending: false })
      .limit(2000);
    if (ee) throw ee;
    for (const r of es as { user_id: string; date: DayKey; weight_kg: number | string | null; kcal: number | null; steps: number | null; sport: DayEntry['sport'] | null }[]) {
      if (r.date === today) {
        const e: DayEntry = { date: r.date };
        if (r.weight_kg != null) e.weightKg = Number(r.weight_kg);
        if (r.kcal != null) e.kcal = r.kcal;
        if (r.steps != null) e.steps = r.steps;
        if (r.sport != null) e.sport = r.sport;
        entries[r.user_id] = e;
      } else if (r.weight_kg != null && prevKg[r.user_id] == null) prevKg[r.user_id] = Number(r.weight_kg);
    }
  }

  // Likes on my own days from the last week (RLS lets the owner read them).
  const { data: lk, error: le } = await supabase
    .from('likes')
    .select('liker, entry_date')
    .eq('entry_user', me)
    .neq('liker', me)
    .gte('created_at', addDays(now, -7).toISOString())
    .order('created_at', { ascending: false })
    .limit(500);
  if (le) throw le;
  const likes = (lk as { liker: string; entry_date: DayKey }[]).map((l) => ({ ...l, key: `${l.liker}:${l.entry_date}` }));
  const likeKeys = likes.map((l) => l.key);

  // First run: remember what is already there, announce nothing.
  if (!prev) {
    for (const [id, e] of Object.entries(entries))
      for (const k of ['steps', 'sport', 'weight', 'kcal'] as Kind[]) if (message(k, '', e, prevKg[id] ?? null, settings)) state.sent[`${id}:${k}`] = today;
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ ...state, requests: incoming, friends, likes: likeKeys }));
    return;
  }

  const out: { body: string; mark: () => void; user: string; tab?: 'logs' }[] = [];
  for (const id of incoming) if (!state.requests.includes(id)) out.push({ user: id, body: 'request', mark: () => state.requests.push(id) });
  for (const id of acceptedMine) if (!state.friends.includes(id)) out.push({ user: id, body: 'accepted', mark: () => state.friends.push(id) });
  // Updated from a version without likes: take what is there as the baseline.
  const seen = (state.likes = state.likes ? state.likes.filter((k) => likeKeys.includes(k)) : likeKeys);
  for (const id of new Set(likes.filter((l) => !seen.includes(l.key)).map((l) => l.liker))) {
    const fresh = likes.filter((l) => l.liker === id && !seen.includes(l.key));
    // One a day per person, so liking, unliking and liking again stays one notification.
    if (state.sent[`${id}:like`]) {
      seen.push(...fresh.map((l) => l.key));
      continue;
    }
    out.push({
      user: id,
      tab: 'logs',
      body: fresh.length > 1 ? t.notif.friendLikes('\u0000', fresh.length) : t.notif.friendLike('\u0000', dayLabel(fresh[0].entry_date)),
      mark: () => {
        seen.push(...fresh.map((l) => l.key));
        state.sent[`${id}:like`] = today;
      },
    });
  }
  for (const [id, e] of Object.entries(entries)) {
    for (const k of ['weight', 'sport', 'steps', 'kcal'] as Kind[]) {
      const key = `${id}:${k}`;
      if (state.sent[key]) continue;
      const body = message(k, '\u0000', e, prevKg[id] ?? null, settings);
      if (body) {
        out.push({ user: id, body, mark: () => (state.sent[key] = today) });
        break; // one per friend per run
      }
    }
  }
  // Keep lists in step with the server (removed friends, withdrawn requests).
  state.requests = state.requests.filter((id) => incoming.includes(id));
  state.friends = state.friends.filter((id) => friends.includes(id));

  const hour = now.getHours();
  const quiet = hour >= QUIET_FROM || hour < QUIET_TO;
  const send = quiet ? [] : out.slice(0, Math.max(0, Math.min(PER_RUN, DAILY_CAP - state.count)));
  if (send.length) {
    const ids = [...new Set(send.map((s) => s.user))];
    const { data: profs } = await supabase.from('profiles').select('id, username').in('id', ids);
    const names = new Map((profs as { id: string; username: string | null }[] | null)?.map((p) => [p.id, p.username]) ?? []);
    await ensureChannel();
    for (const s of send) {
      const who = handle(names.get(s.user));
      const body = s.body === 'request' ? t.notif.friendRequest(who) : s.body === 'accepted' ? t.notif.friendAccepted(who) : s.body.replace('\u0000', who);
      await Notifications.scheduleNotificationAsync({
        content: { title: t.notif.title, body, data: { tab: s.tab ?? 'profile' } },
        trigger: Platform.OS === 'android' ? { channelId: 'friends' } : null,
      });
      s.mark();
      state.count++;
    }
  }
  // Friend requests found during quiet hours stay unannounced until morning; activity too.
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
}

if (supported) {
  TaskManager.defineTask(FRIENDS_TASK, async () => {
    try {
      await checkFriends();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (e) {
      console.error('friend check failed', e);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** Turns the background check on or off (signed in + setting on + notifications allowed). */
export async function setFriendChecks(on: boolean) {
  if (!supported) return;
  const registered = await TaskManager.isTaskRegisteredAsync(FRIENDS_TASK);
  if (on && !registered) await BackgroundTask.registerTaskAsync(FRIENDS_TASK, { minimumInterval: 15 });
  if (!on && registered) await BackgroundTask.unregisterTaskAsync(FRIENDS_TASK);
}

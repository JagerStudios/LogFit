import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LogData, Settings } from './types';
import { DEFAULT_REMINDER, GOALS } from '../config';
import { CLOUD } from '../lib/supabase';

// The published web build is a public demo: nothing is persisted, a page reload starts empty.
// On iOS/Android (and the local web dev server, which syncs) everything is stored on the device.
const PERSIST = CLOUD;

const DATA_KEY = 'logfit:data:v1';
const SETTINGS_KEY = 'logfit:settings:v1';

export const emptyData = (): LogData => ({ schema: 1, entries: {} });
export const defaultSettings = (): Settings => ({
  theme: 'system',
  weightUnit: 'kg',
  reminder: { ...DEFAULT_REMINDER },
  weekly: true,
  learnTime: true,
  weightNudge: true,
  friendNotifs: true,
  unlocked: {},
  notifAsked: false,
  goals: { ...GOALS },
});

export async function loadAll(): Promise<{ data: LogData; settings: Settings }> {
  if (!PERSIST) return { data: emptyData(), settings: defaultSettings() };
  const [[, d], [, s]] = await AsyncStorage.multiGet([DATA_KEY, SETTINGS_KEY]);
  const data = d ? (JSON.parse(d) as LogData) : emptyData();
  const saved = s ? (JSON.parse(s) as Partial<Settings>) : {};
  const defaults = defaultSettings();
  const settings = { ...defaults, ...saved, goals: { ...defaults.goals, ...saved.goals }, unlocked: { ...defaults.unlocked, ...saved.unlocked } };
  return { data, settings };
}

// Writes are coalesced so fast typing doesn't hammer storage.
let pending: ReturnType<typeof setTimeout> | undefined;
export function saveData(data: LogData) {
  if (!PERSIST) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = undefined;
    AsyncStorage.setItem(DATA_KEY, JSON.stringify(data)).catch((e) => console.error('saveData failed', e));
  }, 250);
}

export function saveSettings(s: Settings) {
  if (!PERSIST) return;
  AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s)).catch((e) => console.error('saveSettings failed', e));
}

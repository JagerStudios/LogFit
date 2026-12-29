import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { DayEntry, LogData, Settings } from '../data/types';
import { isComplete, isLogged } from '../data/types';
import { addDays, fromKey, toKey, type DayKey } from './date';
import { fmtDelta, fmtInt } from './format';
import { weekSummary } from './streak';
import { nextUnlock } from './unlocks';
import { t } from '../i18n';

/**
 * Reminders that adapt to the user (a just-in-time nudge, not a nag). Everything is computed on
 * the phone from the user's own log; nothing about it leaves the device.
 *
 * - Monday 07:00, phone's local time: the weekly weigh-in. Weight is not asked for on other days.
 * - Besides that, at most one notification a day, at the time the user usually logs (or the time they chose).
 * - The text names what is still missing today, or the logging streak.
 * - Quiet days ramp down: normal reminders, then one message on day 3, one on day 7, a last one
 *   on day 14, then nothing until the app is opened again.
 * - Three ignored reminders in a row halve the frequency.
 * - Never judges the numbers: it asks to log, not to eat less or weigh less.
 *
 * Local notifications can't check the log when they fire, so the next two weeks are planned
 * ahead and re-planned whenever the app opens or the log changes.
 */

const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const DAYS_AHEAD = 14;
const META_KEY = 'logfit:notif:v1';
const LEARN_MIN_SAMPLES = 5;
const LEARN_WINDOW_DAYS = 14;
/** Monday (1 = Sunday) at 07:00. A calendar trigger, so it is 07:00 wherever the phone is. */
const WEIGH_IN = { weekday: 2, hour: 7, minute: 0 };

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

interface Meta {
  /** Minute of the day when something was first logged, per day (last few weeks only). */
  logTimes: Record<DayKey, number>;
  /** Reminders in a row that fired with the day still unlogged. */
  ignored: number;
  /** What the last plan scheduled, so the next run can tell which reminders were answered. */
  planned: { day: DayKey; at: number }[];
}

let meta: Meta | null = null;
async function loadMeta(): Promise<Meta> {
  if (meta) return meta;
  const s = await AsyncStorage.getItem(META_KEY);
  meta = { logTimes: {}, ignored: 0, planned: [], ...(s ? (JSON.parse(s) as Partial<Meta>) : {}) };
  return meta;
}
async function saveMeta(m: Meta) {
  meta = m;
  await AsyncStorage.setItem(META_KEY, JSON.stringify(m));
}

/** Notes when the user logs on a day (first time only), to learn their usual time. */
export async function recordLogTime(day: DayKey) {
  if (!supported) return;
  const m = await loadMeta();
  if (m.logTimes[day] != null) return;
  const now = new Date();
  const cutoff = toKey(addDays(now, -LEARN_WINDOW_DAYS * 2));
  const logTimes = Object.fromEntries(Object.entries(m.logTimes).filter(([k]) => k >= cutoff));
  logTimes[day] = now.getHours() * 60 + now.getMinutes();
  await saveMeta({ ...m, logTimes });
}

/** A tap on a reminder means it worked: reset the back-off. */
async function answered() {
  const m = await loadMeta();
  if (m.ignored) await saveMeta({ ...m, ignored: 0 });
}

/** Median minute of the day the user logged over the last two weeks, plus 30 minutes. */
function learnedMinute(m: Meta, now: Date): number | null {
  const from = toKey(addDays(now, -LEARN_WINDOW_DAYS));
  const xs = Object.entries(m.logTimes)
    .filter(([k]) => k >= from)
    .map(([, v]) => v)
    .sort((a, b) => a - b);
  if (xs.length < LEARN_MIN_SAMPLES) return null;
  const mid = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
  const at = Math.round((mid + 30) / 5) * 5;
  return Math.min(Math.max(at, 7 * 60), 23 * 60 + 30);
}

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** The learned reminder time as "22:30", or null while there is too little to learn from. */
export async function learnedTime(): Promise<string | null> {
  if (!supported) return null;
  const min = learnedMinute(await loadMeta(), new Date());
  return min == null ? null : hhmm(min);
}

export async function requestReminderPermission(): Promise<boolean> {
  if (!supported) return false;
  await ensureChannels();
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function ensureChannels() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminder', { name: t.notif.channel, importance: Notifications.AndroidImportance.DEFAULT });
    await Notifications.setNotificationChannelAsync('weekly', { name: t.notif.weeklyChannel, importance: Notifications.AndroidImportance.DEFAULT });
    await Notifications.setNotificationChannelAsync('weigh-in', { name: t.weighIn.title, importance: Notifications.AndroidImportance.DEFAULT });
  }
  await Notifications.setNotificationCategoryAsync('log-y', [
    { identifier: 'yesterday', buttonTitle: t.notif.addYesterday, options: { opensAppToForeground: true } },
  ]);
}

type Field = 'kcal' | 'steps' | 'sport';
const missing = (e?: DayEntry): Field[] => {
  const out: Field[] = [];
  if (e?.kcal == null) out.push('kcal');
  if (e?.steps == null) out.push('steps');
  if (e?.sport == null) out.push('sport');
  return out;
};
const list = (fs: Field[]) => {
  const words = fs.map((f) => t.notif.fields[f]);
  return words.length > 1 ? `${words.slice(0, -1).join(', ')}${t.notif.and}${words[words.length - 1]}` : words[0];
};

/** Days in a row with something logged, ending on `day`. */
function runEnding(entries: Record<DayKey, DayEntry>, day: DayKey): number {
  let n = 0;
  for (let d = fromKey(day); isLogged(entries[toKey(d)]); d = addDays(d, -1)) n++;
  return n;
}

const daysBetween = (a: DayKey, b: DayKey) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);

interface Planned {
  day: DayKey;
  at: Date;
  title: string;
  body: string;
  channel: 'reminder' | 'weekly';
  /** Offer "Add yesterday" when the day before is empty. */
  yesterday: boolean;
  /** Counts toward the ignored back-off (the regular reminders do; the ramp-down ones don't). */
  daily: boolean;
}

/** The plan for the next two weeks. Pure: the same inputs always give the same notifications. */
export function planReminders(settings: Settings, data: LogData, m: Meta, now: Date): Planned[] {
  const entries = data.entries;
  const today = toKey(now);
  const minute = (settings.learnTime && learnedMinute(m, now)) || settings.reminder.hour * 60 + settings.reminder.minute;
  const logged = Object.keys(entries).filter((k) => k <= today && isLogged(entries[k])).sort();
  // Without any log yet, treat yesterday as the last active day so the ramp still applies.
  const last = logged[logged.length - 1] ?? toKey(addDays(now, -1));
  const unlock = nextUnlock(entries, settings.unlocked);
  const out: Planned[] = [];

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(now, i);
    const day = toKey(date);
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(minute / 60), minute % 60);
    const e = entries[day];
    const gap = daysBetween(last, day);
    const prevEmpty = !isLogged(entries[toKey(addDays(date, -1))]);

    // Sunday: the weekly summary is that day's one notification.
    if (settings.weekly && date.getDay() === 0) {
      if (at <= now) continue;
      const s = weekSummary(entries, date);
      const parts = [t.notif.weekSteps(fmtInt(s.steps)), t.notif.weekWorkouts(s.workouts)];
      if (s.weightDelta != null) parts.push(t.notif.weekWeight(fmtDelta(s.weightDelta)));
      let body = s.logged ? parts.join(' · ') : t.notif.weekEmpty;
      if (settings.reminder.enabled && !isComplete(e)) body = `${body.replace(/\.$/, '')}. ${t.notif.weekTodayToo}`;
      out.push({ day, at, title: t.notif.weeklyTitle, body, channel: 'weekly', yesterday: false, daily: false });
      continue;
    }
    if (!settings.reminder.enabled) continue;
    if (i === 0 && isComplete(e)) continue;

    let body: string | null = null;
    let daily = true;
    if (gap <= 2) {
      // Halve the frequency after three ignored reminders (skip every other future day).
      if (m.ignored >= 3 && i % 2 === 1) continue;
      if (i === 0 && isLogged(e)) body = t.notif.todayLeft(list(missing(e)));
      else {
        const run = runEnding(entries, toKey(addDays(date, -1)));
        body = run >= 2 ? t.notif.streak(run) : i === 0 ? t.notif.todayNone : t.notif.body;
      }
      if (unlock && unlock.left > 0 && unlock.left <= 3 && !(i === 0 && isLogged(e)) && i < 2)
        body = `${body.replace(/\.$/, '')}. ${t.notif.unlock(unlock.left, t.tabs[unlock.feature])}`;
    } else {
      daily = false;
      if (gap === 3) body = t.notif.comeback;
      else if (gap === 7) body = t.notif.week;
      else if (gap === 14) body = t.notif.pause;
    }
    if (!body || at <= now) continue;
    out.push({ day, at, title: t.notif.title, body, channel: 'reminder', yesterday: prevEmpty && gap <= 3, daily });
  }
  return out;
}

/** Re-plans every reminder. Called on launch, when settings change and when the log changes. */
export async function rescheduleReminders(settings: Settings, data: LogData) {
  if (!supported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = new Date();
  const today = toKey(now);
  let m = await loadMeta();

  // Reminders from the previous plan that have fired: answered if that day got logged.
  let ignored = m.ignored;
  const pending: Meta['planned'] = [];
  for (const p of m.planned) {
    if (p.at > now.getTime() || p.day === today) {
      if (p.at <= now.getTime()) pending.push(p);
      continue;
    }
    ignored = isLogged(data.entries[p.day]) ? 0 : ignored + 1;
  }
  m = { ...m, ignored, planned: pending };

  if (!settings.reminder.enabled && !settings.weekly && !settings.weightNudge) return saveMeta(m);
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return saveMeta(m);
  await ensureChannels();

  if (settings.weightNudge)
    await Notifications.scheduleNotificationAsync({
      content: { title: t.weighIn.title, body: t.weighIn.notif, data: { weighIn: true } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, ...WEIGH_IN, channelId: 'weigh-in' },
    });

  const plan = planReminders(settings, data, m, now);
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: p.title,
        body: p.body,
        data: { focus: true, day: p.day },
        ...(p.yesterday ? { categoryIdentifier: 'log-y' } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: p.channel },
    });
  }
  await saveMeta({ ...m, planned: [...pending, ...plan.filter((p) => p.daily).map((p) => ({ day: p.day, at: p.at.getTime() }))] });
}

/** Text that changes the Sunday summary, so callers can re-plan when the numbers move. */
export function weeklyKey(data: LogData): string {
  const s = weekSummary(data.entries, new Date());
  return `${s.steps}|${s.workouts}|${s.weightDelta ?? ''}|${s.logged}`;
}

/**
 * Calls `onOpen` when the user taps a reminder (also the one that launched the app), with the
 * day to open: the reminder's own day, or the day before for "Add yesterday". Friend
 * notifications open a tab and Monday's weigh-in opens its card instead.
 */
export function onReminderTap({ onOpen, onTab, onWeighIn }: { onOpen: (day: DayKey | null) => void; onTab: (tab: 'profile' | 'logs') => void; onWeighIn: () => void }): () => void {
  if (!supported) return () => {};
  const handle = (r: Notifications.NotificationResponse) => {
    const d = r.notification.request.content.data;
    if (d?.tab === 'profile' || d?.tab === 'logs') return onTab(d.tab);
    if (d?.weighIn) return onWeighIn();
    answered().catch((e) => console.error('reminder answered failed', e));
    const day = (r.notification.request.content.data?.day as DayKey | undefined) ?? null;
    if (r.actionIdentifier === 'yesterday' && day) onOpen(toKey(addDays(fromKey(day), -1)));
    else onOpen(day);
  };
  Notifications.getLastNotificationResponseAsync().then((r) => {
    if (r) {
      handle(r);
      Notifications.clearLastNotificationResponseAsync?.();
    }
  });
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

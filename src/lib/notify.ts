import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { LogData, Settings } from '../data/types';
import { isComplete } from '../data/types';
import { addDays, toKey } from './date';
import { fmtDelta, fmtInt } from './format';
import { weekSummary } from './streak';
import { t } from '../i18n';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const DAYS_AHEAD = 14;

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function requestReminderPermission(): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminder', {
      name: t.notif.channel,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/**
 * Local notifications cannot check app state when they fire, so instead we schedule
 * one-off reminders for the next two weeks and simply leave out any day that is already
 * complete. Called on launch, when settings change, and when today's completeness changes.
 */
export async function rescheduleReminders(settings: Settings, data: LogData) {
  if (!supported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!settings.reminder.enabled && !settings.weekly) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const now = new Date();
  if (settings.weekly) await scheduleWeekly(data, now);
  if (!settings.reminder.enabled) return;
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(now, i);
    const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), settings.reminder.hour, settings.reminder.minute);
    if (when <= now || isComplete(data.entries[toKey(day)])) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: t.notif.title, body: t.notif.body, data: { focus: true } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminder' },
    });
  }
}

/**
 * One notification on the coming Sunday at 20:00 with the week's totals. The text is fixed
 * when scheduled, so this runs again whenever the week's numbers change.
 */
async function scheduleWeekly(data: LogData, now: Date) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('weekly', {
      name: t.notif.weeklyChannel,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const sunday = addDays(now, (7 - now.getDay()) % 7);
  let when = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), 20, 0);
  if (when <= now) when = addDays(when, 7);
  when.setHours(20, 0, 0, 0);
  const s = weekSummary(data.entries, when);
  const parts = [t.notif.weekSteps(fmtInt(s.steps)), t.notif.weekWorkouts(s.workouts)];
  if (s.weightDelta != null) parts.push(t.notif.weekWeight(fmtDelta(s.weightDelta)));
  await Notifications.scheduleNotificationAsync({
    content: { title: t.notif.weeklyTitle, body: s.logged ? parts.join(' · ') : t.notif.weekEmpty, data: { weekly: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'weekly' },
  });
}

/** Weekly summary text key, so callers can reschedule when the numbers change. */
export function weeklyKey(data: LogData): string {
  const s = weekSummary(data.entries, new Date());
  return `${s.steps}|${s.workouts}|${s.weightDelta ?? ''}|${s.logged}`;
}

/** Calls `onOpen` when the user taps a reminder (also for the one that launched the app). */
export function onReminderTap(onOpen: () => void): () => void {
  if (!supported) return () => {};
  Notifications.getLastNotificationResponseAsync().then((r) => {
    if (r) {
      onOpen();
      Notifications.clearLastNotificationResponseAsync?.();
    }
  });
  const sub = Notifications.addNotificationResponseReceivedListener(() => onOpen());
  return () => sub.remove();
}

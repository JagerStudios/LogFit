import type { DayKey } from '../lib/date';
import type { WeightUnit } from '../config';

export type SportType = 'none' | 'weights' | 'other';

/** One record per local day. Missing fields mean "not entered" (never 0). */
export interface DayEntry {
  date: DayKey;
  weightKg?: number;
  kcal?: number;
  steps?: number;
  sport?: SportType;
  sportName?: string;
  sportMinutes?: number;
}

export interface LogData {
  schema: 1;
  entries: Record<DayKey, DayEntry>;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type Unlockable = 'walk' | 'stats';

export interface Settings {
  theme: ThemeMode;
  weightUnit: WeightUnit;
  reminder: { enabled: boolean; hour: number; minute: number };
  /** Sunday-evening summary notification of the week. */
  weekly: boolean;
  /** Move the daily reminder to just after the time the user usually logs. */
  learnTime: boolean;
  /** A morning nudge after 7 days without a weight. */
  weightNudge: boolean;
  /** Notifications about friend requests and what friends logged (checked in the background). */
  friendNotifs: boolean;
  /** Features opened by logging: 'new' until the tab is first visited. Absent = locked. */
  unlocked: Partial<Record<Unlockable, 'new' | 'seen'>>;
  notifAsked: boolean;
  /** Calories above kcalMax and steps below stepsMin are shown in red. */
  goals: Goals;
}

export interface Goals {
  kcalMax: number;
  stepsMin: number;
}

export const isLogged = (e?: DayEntry) =>
  !!e && (e.weightKg != null || e.kcal != null || e.steps != null || e.sport != null);

/** Complete = everything the daily reminder asks for except weight (optional). */
export const isComplete = (e?: DayEntry) => !!e && e.kcal != null && e.steps != null && e.sport != null;

export const didWorkout = (e?: DayEntry) => !!e && (e.sport === 'weights' || e.sport === 'other');

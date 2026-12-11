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

export interface Settings {
  theme: ThemeMode;
  weightUnit: WeightUnit;
  reminder: { enabled: boolean; hour: number; minute: number };
  /** Sunday-evening summary notification of the week. */
  weekly: boolean;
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

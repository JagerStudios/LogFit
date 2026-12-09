import type { DayEntry } from '../data/types';
import { didWorkout } from '../data/types';
import { addDays, fromKey, toKey, weekdayMon, type DayKey } from './date';

export interface WeekStats {
  steps: number | null;
  /** Days with a step count, to judge the average against the daily goal mid-week. */
  stepDays: number;
  avgKcal: number | null;
  workouts: number;
  /** Last minus first weigh-in this week; null with fewer than two weigh-ins. */
  weightChange: number | null;
}

/** Monday and Sunday of the week containing `day`. */
export function weekRange(day: DayKey): { from: DayKey; to: DayKey } {
  const d = fromKey(day);
  const mon = addDays(d, -weekdayMon(d));
  return { from: toKey(mon), to: toKey(addDays(mon, 6)) };
}

export function weekStats(entries: Record<DayKey, DayEntry> | undefined, from: DayKey, to: DayKey): WeekStats {
  const days = Object.values(entries ?? {})
    .filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  const steps = days.filter((e) => e.steps != null);
  const kcal = days.filter((e) => e.kcal != null);
  const weights = days.filter((e) => e.weightKg != null);
  return {
    steps: steps.length ? steps.reduce((a, e) => a + (e.steps ?? 0), 0) : null,
    stepDays: steps.length,
    avgKcal: kcal.length ? Math.round(kcal.reduce((a, e) => a + (e.kcal ?? 0), 0) / kcal.length) : null,
    workouts: days.filter(didWorkout).length,
    weightChange: weights.length >= 2 ? Math.round(((weights[weights.length - 1].weightKg ?? 0) - (weights[0].weightKg ?? 0)) * 10) / 10 : null,
  };
}

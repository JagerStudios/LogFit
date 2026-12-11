import type { DayEntry } from '../data/types';
import { didWorkout } from '../data/types';
import { addDays, fromKey, toKey, type DayKey } from './date';

const met = (e: DayEntry | undefined, min: number) => e?.steps != null && e.steps >= min;

/**
 * Consecutive days that reached the step goal. Today counts once it is reached; until then
 * the streak still stands from yesterday (today is not over yet).
 */
export function stepStreak(entries: Record<DayKey, DayEntry>, min: number, today: DayKey): { current: number; best: number } {
  let d = fromKey(today);
  if (!met(entries[today], min)) d = addDays(d, -1);
  let current = 0;
  while (met(entries[toKey(d)], min)) {
    current++;
    d = addDays(d, -1);
  }
  let best = 0;
  let run = 0;
  let prev: DayKey | null = null;
  for (const k of Object.keys(entries).sort()) {
    if (!met(entries[k], min)) {
      run = 0;
      prev = null;
      continue;
    }
    run = prev && toKey(addDays(fromKey(prev), 1)) === k ? run + 1 : 1;
    prev = k;
    if (run > best) best = run;
  }
  return { current, best: Math.max(best, current) };
}

export interface WeekSummary {
  steps: number;
  workouts: number;
  /** Change between the last weight before the week and the last weight in it, if both exist. */
  weightDelta?: number;
  logged: number;
}

/** Totals for the Monday–Sunday week that contains `day`. */
export function weekSummary(entries: Record<DayKey, DayEntry>, day: Date): WeekSummary {
  const monday = addDays(day, -((day.getDay() + 6) % 7));
  const mondayKey = toKey(monday);
  const sundayKey = toKey(addDays(monday, 6));
  const s: WeekSummary = { steps: 0, workouts: 0, logged: 0 };
  let before: number | undefined;
  let last: number | undefined;
  for (const k of Object.keys(entries).sort()) {
    const e = entries[k];
    if (k < mondayKey) {
      if (e.weightKg != null) before = e.weightKg;
      continue;
    }
    if (k > sundayKey) break;
    s.logged++;
    s.steps += e.steps ?? 0;
    if (didWorkout(e)) s.workouts++;
    if (e.weightKg != null) last = e.weightKg;
  }
  if (before != null && last != null) s.weightDelta = last - before;
  return s;
}

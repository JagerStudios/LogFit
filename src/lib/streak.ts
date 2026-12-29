import type { DayEntry } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { addDays, fromKey, toKey, weekdayMon, type DayKey } from './date';

/** Monday of the day's week, as a key. */
const weekOf = (d: Date) => toKey(addDays(d, -weekdayMon(d)));

/**
 * Logging streak that forgives: one empty day per Monday-Sunday week doesn't break it (and isn't
 * counted). A second empty day in the same week restarts it from the day after the first one.
 * Today only counts once something is logged; until then it isn't an empty day either.
 */
export function logStreak(entries: Record<DayKey, DayEntry>, today: DayKey): { current: number; best: number; restUsed: boolean } {
  const first = Object.keys(entries).filter((k) => k <= today && isLogged(entries[k])).sort()[0];
  let run = 0;
  let best = 0;
  let sinceMiss = 0;
  let missWeek: string | null = null;
  for (let d = first ? fromKey(first) : null; d && toKey(d) <= today; d = addDays(d, 1)) {
    const k = toKey(d);
    if (isLogged(entries[k])) {
      run++;
      sinceMiss++;
      if (run > best) best = run;
    } else if (k !== today) {
      if (missWeek === weekOf(d)) run = sinceMiss;
      missWeek = weekOf(d);
      sinceMiss = 0;
    }
  }
  return { current: run, best, restUsed: missWeek === weekOf(fromKey(today)) };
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

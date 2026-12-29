import type { DayEntry } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { addDays, fromKey, toKey, weekdayMon, type DayKey } from '../lib/date';
import { O, type Theme } from './theme';

/** Calendar dot sizes, in a 16-pt cell. Shared by the year grid and the 7-day strip. */
export const CELL = 16;

export interface DotSpec {
  r: number;
  fill: string;
  /** Thin ring around workout days, so they read without colour. */
  ring?: string;
}

/** The week's weigh-in: the first day of a Monday-Sunday week with a weight, so there is one per week. */
export function isWeighIn(entries: Record<DayKey, DayEntry>, k: DayKey): boolean {
  if (entries[k]?.weightKg == null) return false;
  const d = fromKey(k);
  for (let i = weekdayMon(d); i > 0; i--) if (entries[toKey(addDays(d, -i))]?.weightKg != null) return false;
  return true;
}

/** A dot isn't text, so the light theme can use a real yellow instead of the dark text one. */
export const weighInColor = (th: Theme) => (th.dark ? th.yellow : '#D69400');

export function dotSpec(th: Theme, e: DayEntry | undefined, future: boolean, weighIn = false): DotSpec | null {
  if (future) return null;
  const fill = weighIn ? weighInColor(th) : th.fg;
  if (didWorkout(e)) return { r: 4.6, fill, ring: th.a(O.faint) };
  if (isLogged(e)) return { r: weighIn ? 4 : 3.2, fill };
  return { r: 2.4, fill: th.a(0.2) };
}

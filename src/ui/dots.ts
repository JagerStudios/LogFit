import type { DayEntry } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { O, type Theme } from './theme';

/** Calendar dot sizes, in a 16-pt cell. Shared by the year grid and the 7-day strip. */
export const CELL = 16;

export interface DotSpec {
  r: number;
  fill: string;
  /** Thin ring around workout days, so they read without colour. */
  ring?: string;
}

export function dotSpec(th: Theme, e: DayEntry | undefined, future: boolean): DotSpec | null {
  if (future) return null;
  if (didWorkout(e)) return { r: 4.6, fill: th.fg, ring: th.a(O.faint) };
  if (isLogged(e)) return { r: 3.2, fill: th.fg };
  return { r: 2.4, fill: th.a(0.2) };
}

import type { DayEntry, Unlockable } from '../data/types';
import { isLogged } from '../data/types';

/** Logged days needed before a tab opens. Small goals early on build the habit. */
export const UNLOCK_AT: Record<Unlockable, number> = { stats: 5, walk: 10 };

export const loggedDays = (entries: Record<string, DayEntry>) => Object.values(entries).filter(isLogged).length;

/** The next feature still locked and how many logged days it needs, for reminder copy. */
export function nextUnlock(entries: Record<string, DayEntry>, unlocked: Partial<Record<Unlockable, unknown>>): { feature: Unlockable; left: number } | null {
  const n = loggedDays(entries);
  const order: Unlockable[] = ['stats', 'walk'];
  for (const f of order) if (!unlocked[f]) return { feature: f, left: Math.max(0, UNLOCK_AT[f] - n) };
  return null;
}

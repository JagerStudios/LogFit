import type { DayEntry, Goals } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { addDays, fromKey, toKey, weekdayMon, type DayKey } from './date';
import { fmtInt } from './format';
import { logStreak } from './streak';
import { t } from '../i18n';

const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365];

/**
 * One true sentence about a finished day, the most special first. It only notices good things and
 * never comments on calories or weight.
 */
export function dayInsight(entries: Record<DayKey, DayEntry>, day: DayKey, goals: Goals): string {
  const e = entries[day];
  const streak = logStreak(entries, day).current;
  if (MILESTONES.includes(streak)) return t.done.streak(streak);

  const monday = toKey(addDays(fromKey(day), -weekdayMon(fromKey(day))));
  const twoWeeks = toKey(addDays(fromKey(day), -14));
  const before = Object.values(entries).filter((x) => x.date < day);
  const walked = before.filter((x) => x.steps != null);
  const max = (xs: DayEntry[]) => Math.max(...xs.map((x) => x.steps!));
  const steps = e?.steps ?? 0;

  if (steps > 0 && walked.length >= 7 && steps > max(walked)) return t.done.stepsRecord;
  const thisWeek = walked.filter((x) => x.date >= monday);
  if (steps > 0 && thisWeek.length >= 2 && steps > max(thisWeek)) return t.done.stepsWeek;
  if (didWorkout(e)) {
    const n = before.filter((x) => x.date >= monday && didWorkout(x)).length + 1;
    if (n >= 2) return t.done.workouts(n);
  }
  const recent = walked.filter((x) => x.date >= twoWeeks);
  if (recent.length >= 5) {
    const more = steps - recent.reduce((s, x) => s + x.steps!, 0) / recent.length;
    if (more >= 500) return t.done.stepsMore(fmtInt(Math.round(more / 100) * 100));
  }
  if (steps >= goals.stepsMin) return t.done.stepsGoal;
  return t.done.total(before.filter(isLogged).length + 1);
}

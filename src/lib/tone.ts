import type { Goals } from '../data/types';
import type { Theme } from '../ui/theme';

/** Green = within goal, red = over the calorie limit. */
export const kcalTone = (th: Theme, g: Goals) => (v: number) => (v > g.kcalMax ? th.red : th.green);
/** Green = enough steps, red = below the minimum. */
export const stepsTone = (th: Theme, g: Goals) => (v: number) => (v < g.stepsMin ? th.red : th.green);

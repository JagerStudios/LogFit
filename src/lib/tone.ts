import { GOALS } from '../config';
import type { Theme } from '../ui/theme';

/** Green = within goal, red = over the calorie limit. */
export const kcalTone = (th: Theme) => (v: number) => (v > GOALS.kcalMax ? th.red : th.green);
/** Green = enough steps, red = below the minimum. */
export const stepsTone = (th: Theme) => (v: number) => (v < GOALS.stepsMin ? th.red : th.green);

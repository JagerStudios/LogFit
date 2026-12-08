// Thresholds that decide the accent colours. Green = on target, red = off target.
export const GOALS = {
  /** Daily calories above this are shown in red. */
  kcalMax: 2000,
  /** Daily steps below this are shown in red. */
  stepsMin: 5000,
} as const;

/** Values outside these ranges show a (non-blocking) yellow warning. */
export const PLAUSIBLE = {
  kcal: { min: 300, max: 10000 },
  steps: { min: 0, max: 100000 },
  weightKg: { min: 25, max: 350 },
  minutes: { min: 1, max: 600 },
} as const;

export const DEFAULT_REMINDER = { enabled: true, hour: 21, minute: 0 };

/** Weight unit. Stored values are always kg; only display/entry converts. */
export type WeightUnit = 'kg' | 'lb';
export const KG_PER_LB = 0.45359237;

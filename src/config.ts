// Thresholds that decide the accent colours. Green = on target, red = off target.
/** Default goals; users change them in Settings. */
export const GOALS = {
  /** Daily calories above this are shown in red. */
  kcalMax: 2000,
  /** Daily steps below this are shown in red. */
  stepsMin: 5000,
} as const;

/** Goal ranges and step sizes for the Settings steppers. */
export const GOAL_RANGE = {
  kcalMax: { min: 1000, max: 6000, step: 100 },
  stepsMin: { min: 1000, max: 40000, step: 500 },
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

/** Supabase project. The publishable key is meant to ship inside the app; access is enforced by row-level security. */
export const SUPABASE = {
  url: 'https://bdbqijuhrtkjovehnnbj.supabase.co',
  key: 'sb_publishable_06K5bF53vHCNX87h1jlESQ_aBKDnsjg',
} as const;

/** Sign-in buttons. Apple is wired up but hidden until the Apple Developer account exists. */
export const AUTH_PROVIDERS = { google: true, apple: false } as const;

/** Bump when the terms, privacy policy or consent text change in a way users must accept again. */
export const CONSENT_VERSION = 1;
export const LEGAL = {
  en: { privacy: 'https://logfit.jagerstudios.com/privacy.html', terms: 'https://logfit.jagerstudios.com/terms.html' },
  tr: { privacy: 'https://logfit.jagerstudios.com/tr/privacy.html', terms: 'https://logfit.jagerstudios.com/tr/terms.html' },
} as const;

import { en, type Strings } from './en';

// Single place to pick the language. Add `tr` here when it exists.
const tables: Record<string, Strings> = { en };
export const t: Strings = tables.en;
export const LOCALE = 'en-US';

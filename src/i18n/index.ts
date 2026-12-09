import { getLocales } from 'expo-localization';
import { en, type Strings } from './en';
import { tr } from './tr';

// Turkish devices get Turkish; everything else English. Picked once at start-up.
export const LANG: 'en' | 'tr' = getLocales()[0]?.languageCode === 'tr' ? 'tr' : 'en';
export const t: Strings = LANG === 'tr' ? tr : en;
export const LOCALE = LANG === 'tr' ? 'tr-TR' : 'en-US';

import { t } from '../i18n';

/** Local-time day key: YYYY-MM-DD. Day boundaries follow the device clock. */
export type DayKey = string;

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export const toKey = (d: Date): DayKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromKey = (k: DayKey): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayKey = () => toKey(new Date());

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** 0 = Monday … 6 = Sunday */
export const weekdayMon = (d: Date) => (d.getDay() + 6) % 7;

export const longDate = (k: DayKey) => {
  const d = fromKey(k);
  return `${d.getDate()} ${t.months[d.getMonth()]} ${d.getFullYear()}`;
};

export const shortDate = (k: DayKey) => {
  const d = fromKey(k);
  return t.shortDate(d.getDate(), t.monthsShort[d.getMonth()]);
};

/** "Today", "Yesterday", or the short date. */
export const dayLabel = (k: DayKey) => (k === todayKey() ? t.today.backToToday : k === toKey(addDays(new Date(), -1)) ? t.today.yesterday : shortDate(k));

export const monthLabel = (y: number, m: number) => `${t.months[m]} ${y}`;

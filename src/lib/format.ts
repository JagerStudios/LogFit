import { getLocales } from 'expo-localization';

export const DECIMAL_SEP: string = (() => {
  try {
    return getLocales()[0]?.decimalSeparator || '.';
  } catch {
    return '.';
  }
})();

/** 12480 -> "12,480" (stable, no Intl dependency). */
export const fmtInt = (n: number) => {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return n < 0 ? `−${s}` : s;
};

export const fmtWeight = (kg: number) => kg.toFixed(1);

/** Signed delta with a real minus sign: "−0.3", "+1.2", "0.0". */
export const fmtDelta = (n: number, digits = 1) => {
  const v = Math.abs(n).toFixed(digits);
  if (Number(v) === 0) return (0).toFixed(digits);
  return `${n < 0 ? '−' : '+'}${v}`;
};

/** Accepts digits only; returns undefined for empty. */
export const parseIntInput = (s: string): number | undefined => {
  const d = s.replace(/[^0-9]/g, '');
  return d ? Number(d) : undefined;
};

/** Accepts "82.4" or "82,4". Returns undefined for empty / invalid. */
export const parseDecimalInput = (s: string): number | undefined => {
  const c = s.replace(',', '.').replace(/[^0-9.]/g, '');
  if (!c || c === '.') return undefined;
  const n = Number(c);
  return Number.isFinite(n) ? n : undefined;
};

/** Keeps only digits and a single decimal separator while typing. */
export const sanitizeDecimal = (s: string) => {
  let out = '';
  let sep = false;
  for (const ch of s) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if ((ch === '.' || ch === ',') && !sep) {
      out += ch;
      sep = true;
    }
  }
  return out;
};

import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { DayEntry, LogData, SportType } from '../data/types';

const COLS = ['date', 'weight_kg', 'kcal', 'steps', 'sport', 'sport_name', 'sport_minutes'] as const;

export const toJSON = (data: LogData) =>
  JSON.stringify({ app: 'logfit', schema: data.schema, exportedAt: new Date().toISOString(), entries: Object.values(data.entries).sort((a, b) => (a.date < b.date ? -1 : 1)) }, null, 2);

const csvCell = (v: unknown) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCSV = (data: LogData) =>
  [
    COLS.join(','),
    ...Object.values(data.entries)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((e) => [e.date, e.weightKg, e.kcal, e.steps, e.sport, e.sportName, e.sportMinutes].map(csvCell).join(',')),
  ].join('\n');

function parseCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out;
}

const num = (s: unknown) => {
  if (s === '' || s == null) return undefined;
  const n = Number(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};
const sport = (s: unknown): SportType | undefined => (s === 'none' || s === 'weights' || s === 'other' ? s : undefined);
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Accepts a LogFit JSON or CSV export. Throws on anything else. */
export function parseImport(text: string): DayEntry[] {
  const trimmed = text.trim();
  let rows: DayEntry[];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const j = JSON.parse(trimmed);
    const list: any[] = Array.isArray(j) ? j : Array.isArray(j.entries) ? j.entries : Object.values(j.entries ?? {});
    rows = list.map((e) => ({
      date: e.date,
      weightKg: num(e.weightKg),
      kcal: num(e.kcal),
      steps: num(e.steps),
      sport: sport(e.sport),
      sportName: e.sportName || undefined,
      sportMinutes: num(e.sportMinutes),
    }));
  } else {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const head = parseCSVLine(lines[0]).map((h) => h.trim());
    const idx = (c: string) => head.indexOf(c);
    if (idx('date') < 0) throw new Error('CSV has no "date" column');
    rows = lines.slice(1).map((l) => {
      const c = parseCSVLine(l);
      const g = (k: string) => (idx(k) >= 0 ? c[idx(k)] : undefined);
      return {
        date: g('date')!,
        weightKg: num(g('weight_kg')),
        kcal: num(g('kcal')),
        steps: num(g('steps')),
        sport: sport(g('sport')),
        sportName: g('sport_name') || undefined,
        sportMinutes: num(g('sport_minutes')),
      };
    });
  }
  const valid = rows.filter((r) => isDate(r.date));
  if (!valid.length) throw new Error('No valid rows found');
  return valid.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as unknown as DayEntry);
}

export async function shareFile(name: string, content: string, mime: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(content);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

/** Returns the picked file's text, or null if cancelled. */
export async function pickTextFile(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,.csv,application/json,text/csv';
      input.onchange = async () => resolve(input.files?.[0] ? await input.files[0].text() : null);
      input.click();
    });
  }
  const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/csv', 'text/comma-separated-values', 'text/plain', '*/*'] });
  if (res.canceled) return null;
  return res.result.text();
}

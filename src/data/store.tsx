import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { DayEntry, LogData, Settings } from './types';
import { emptyData, saveData, saveSettings } from './storage';
import { bindStore, markDirty } from './sync';
import type { DayKey } from '../lib/date';

interface WeightPoint {
  date: DayKey;
  kg: number;
}

interface Store {
  data: LogData;
  settings: Settings;
  /** Sorted ascending by date. */
  weights: WeightPoint[];
  /** Previously used names for "Other" workouts, most recent first. */
  sportNames: string[];
  updateEntry: (date: DayKey, patch: Partial<DayEntry>) => void;
  deleteEntry: (date: DayKey) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  replaceEntries: (entries: Record<DayKey, DayEntry>) => void;
  /** Lets a notification tap ask Today to focus its first empty field. */
  focusNonce: number;
  /** Day the last focus request asked Today to show (null = today). */
  focusDay: DayKey | null;
  requestFocus: (day?: DayKey | null) => void;
}

const Ctx = createContext<Store | null>(null);

const clean = (e: DayEntry): DayEntry => {
  const out: DayEntry = { date: e.date };
  if (e.weightKg != null) out.weightKg = e.weightKg;
  if (e.kcal != null) out.kcal = e.kcal;
  if (e.steps != null) out.steps = e.steps;
  if (e.sport != null) out.sport = e.sport;
  if (e.sport === 'other') {
    if (e.sportName) out.sportName = e.sportName;
    if (e.sportMinutes != null) out.sportMinutes = e.sportMinutes;
  }
  return out;
};

export function DataProvider({
  initialData,
  initialSettings,
  children,
}: {
  initialData: LogData;
  initialSettings: Settings;
  children: React.ReactNode;
}) {
  const [data, setData] = useState(initialData);
  const [settings, setSettings] = useState(initialSettings);
  const [focusNonce, setFocusNonce] = useState(0);
  const [focusDay, setFocusDay] = useState<DayKey | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Lets the sync engine read local entries and apply remote changes (without re-marking them dirty).
  useEffect(() => {
    bindStore({
      getEntries: () => dataRef.current.entries,
      applyRemote: (upserts, deletes) => {
        if (!upserts.length && !deletes.length) return;
        setData((prev) => {
          const entries = { ...prev.entries };
          upserts.forEach((e) => (entries[e.date] = e));
          deletes.forEach((d) => delete entries[d]);
          const next: LogData = { ...prev, entries };
          dataRef.current = next;
          saveData(next);
          return next;
        });
      },
      wipe: () => {
        const next = emptyData();
        dataRef.current = next;
        saveData(next);
        setData(next);
      },
    });
  }, []);

  const updateEntry = useCallback((date: DayKey, patch: Partial<DayEntry>) => {
    setData((prev) => {
      const merged = clean({ ...(prev.entries[date] ?? { date }), ...patch, date });
      const entries = { ...prev.entries };
      if (Object.keys(merged).length === 1) delete entries[date];
      else entries[date] = merged;
      const next: LogData = { ...prev, entries };
      saveData(next);
      return next;
    });
    markDirty([date]);
  }, []);

  const deleteEntry = useCallback((date: DayKey) => {
    setData((prev) => {
      if (!prev.entries[date]) return prev;
      const entries = { ...prev.entries };
      delete entries[date];
      const next: LogData = { ...prev, entries };
      saveData(next);
      return next;
    });
    markDirty([date]);
  }, []);

  const replaceEntries = useCallback((entries: Record<DayKey, DayEntry>) => {
    const prev = dataRef.current.entries;
    const changed = [...new Set([...Object.keys(prev), ...Object.keys(entries)])].filter(
      (d) => JSON.stringify(prev[d]) !== JSON.stringify(entries[d]),
    );
    const next: LogData = { schema: 1, entries };
    saveData(next);
    setData(next);
    markDirty(changed);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const weights = useMemo(
    () =>
      Object.values(data.entries)
        .filter((e) => e.weightKg != null)
        .map((e) => ({ date: e.date, kg: e.weightKg as number }))
        .sort((a, b) => (a.date < b.date ? -1 : 1)),
    [data.entries],
  );

  const sportNames = useMemo(() => {
    const seen = new Map<string, string>();
    Object.values(data.entries)
      .filter((e) => e.sport === 'other' && e.sportName)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .forEach((e) => {
        const k = e.sportName!.trim().toLowerCase();
        if (k && !seen.has(k)) seen.set(k, e.sportName!.trim());
      });
    return [...seen.values()].slice(0, 6);
  }, [data.entries]);

  const requestFocus = useCallback((day?: DayKey | null) => {
    setFocusDay(day ?? null);
    setFocusNonce((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({ data, settings, weights, sportNames, updateEntry, deleteEntry, updateSettings, replaceEntries, focusNonce, focusDay, requestFocus }),
    [data, settings, weights, sportNames, updateEntry, deleteEntry, updateSettings, replaceEntries, focusNonce, focusDay, requestFocus],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside DataProvider');
  return s;
}

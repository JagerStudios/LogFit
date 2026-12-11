import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from './store';
import { addDays, toKey, type DayKey } from '../lib/date';
import { hasStepPermission, hasStepSensor, readDailySteps, requestStepPermission, startCounting, stepsSupported, stopCounting } from '../lib/stepCounter';

const KEY = 'logfit:steps:v1';
const WINDOW_DAYS = 7;
const POLL_MS = 15_000;

/**
 * `auto[day]`: the step count last written from the phone's step counter.
 * `null` means the user typed their own number that day, so it is never overwritten.
 */
interface Saved {
  enabled: boolean;
  auto: Record<DayKey, number | null>;
}

interface Steps {
  /** This build can count steps (Android with the native module). */
  supported: boolean;
  /** The phone has a step counter sensor (null while unknown). */
  sensor: boolean | null;
  /** Counting is on and the "Physical activity" permission is granted. */
  on: boolean;
  error: string | null;
  enable: () => Promise<boolean>;
  disable: () => void;
  /** True when the day's steps came from the step counter (shown grey). */
  isAuto: (date: DayKey, steps: number | undefined) => boolean;
  /** The user edited the day's steps: keep their number from now on. */
  markManual: (date: DayKey) => void;
}

const Ctx = createContext<Steps | null>(null);
export const useSteps = () => useContext(Ctx);

export function StepsProvider({ children }: { children: React.ReactNode }) {
  const { data, updateEntry } = useStore();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [sensor, setSensor] = useState<boolean | null>(null);
  const [granted, setGranted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Latest values for the polling callback, without restarting the poll on every change.
  const entries = useRef(data.entries);
  const savedRef = useRef(saved);
  useEffect(() => {
    entries.current = data.entries;
    savedRef.current = saved;
  });

  const persist = useCallback((next: Saved) => {
    savedRef.current = next;
    setSaved(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch((e) => console.error('save steps failed', e));
  }, []);

  useEffect(() => {
    if (!stepsSupported) return;
    setSensor(hasStepSensor());
    AsyncStorage.getItem(KEY)
      .then((s) => setSaved(s ? { enabled: false, auto: {}, ...JSON.parse(s) } : { enabled: false, auto: {} }))
      .catch((e) => {
        console.error('load steps failed', e);
        setSaved({ enabled: false, auto: {} });
      });
  }, []);

  // The permission can be taken away in system settings at any time: re-check on resume.
  const enabled = !!saved?.enabled;
  useEffect(() => {
    if (!enabled) return setGranted(false);
    const check = () =>
      hasStepPermission()
        .then((ok) => {
          setGranted(ok);
          // Re-arm the background sampler (no-op when it is already scheduled).
          if (ok) startCounting();
        })
        .catch((e) => {
          console.error('step permission check failed', e);
          setGranted(false);
        });
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [enabled]);

  const on = enabled && granted;

  const sync = useCallback(async () => {
    const cur = savedRef.current;
    if (!cur?.enabled) return;
    let counts: Record<DayKey, number>;
    try {
      counts = await readDailySteps();
      setError(null);
    } catch (e) {
      console.error('read steps failed', e);
      setError((e as Error).message);
      return;
    }
    const oldest = toKey(addDays(new Date(), -(WINDOW_DAYS - 1)));
    const auto = { ...cur.auto };
    let changed = false;
    for (const [k, n] of Object.entries(counts)) {
      if (k < oldest || !n) continue;
      const a = auto[k];
      const steps = entries.current[k]?.steps;
      if (a === null) continue; // user's own number
      if (a === undefined && steps != null) continue; // typed before counting was on
      if (steps === n && a === n) continue;
      updateEntry(k, { steps: n });
      auto[k] = n;
      changed = true;
    }
    for (const k of Object.keys(auto)) {
      if (k >= oldest) continue;
      delete auto[k];
      changed = true;
    }
    if (changed) persist({ ...cur, auto });
  }, [updateEntry, persist]);

  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      sync();
      timer ??= setInterval(sync, POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [on, sync]);

  const enable = useCallback(async () => {
    setError(null);
    try {
      const ok = (await hasStepPermission()) || (await requestStepPermission());
      if (ok) startCounting();
      persist({ enabled: ok, auto: savedRef.current?.auto ?? {} });
      setGranted(ok);
      return ok;
    } catch (e) {
      console.error('enable steps failed', e);
      setError((e as Error).message);
      return false;
    }
  }, [persist]);

  const disable = useCallback(() => {
    stopCounting();
    persist({ enabled: false, auto: {} });
    setGranted(false);
  }, [persist]);

  const isAuto = useCallback((date: DayKey, steps: number | undefined) => on && steps != null && saved?.auto[date] === steps, [on, saved]);

  const markManual = useCallback(
    (date: DayKey) => {
      const cur = savedRef.current;
      if (!cur?.enabled || cur.auto[date] === null) return;
      persist({ ...cur, auto: { ...cur.auto, [date]: null } });
    },
    [persist],
  );

  const value = useMemo<Steps>(
    () => ({ supported: stepsSupported, sensor, on, error, enable, disable, isAuto, markManual }),
    [sensor, on, error, enable, disable, isAuto, markManual],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

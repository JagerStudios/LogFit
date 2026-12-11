import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { loadActive, metres, onActiveWalk, setActive, WALK_TASK, walkSupported, type ActiveWalk, type WalkPoint } from '../lib/walkTask';
import { readDailySteps } from '../lib/stepCounter';
import { toKey } from '../lib/date';
import { t } from '../i18n';

const KEY = 'logfit:walks:v1';

/** A finished walk. Stored only on this phone. */
export interface Walk {
  id: string;
  start: number;
  end: number;
  /** metres */
  distance: number;
  /** [lng, lat] */
  line: [number, number][];
  steps?: number;
}

export const walkDistance = (pts: WalkPoint[]) => pts.reduce((sum, p, i) => (i ? sum + metres(pts[i - 1], p) : 0), 0);

async function loadWalks(): Promise<Walk[]> {
  const s = await AsyncStorage.getItem(KEY);
  return s ? (JSON.parse(s) as Walk[]) : [];
}

async function saveWalks(ws: Walk[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(ws));
}

async function todaySteps(): Promise<number | undefined> {
  try {
    return (await readDailySteps())[toKey(new Date())];
  } catch (e) {
    console.error('read steps for walk failed', e);
    return undefined;
  }
}

/** Turns the recording into a saved walk (dropped if it has no real route). */
async function finish(w: ActiveWalk, stepsEnd: number | undefined): Promise<Walk | null> {
  await setActive(null);
  if (w.points.length < 2) return null;
  const end = w.points[w.points.length - 1][2];
  const walk: Walk = {
    id: String(w.start),
    start: w.start,
    end,
    distance: Math.round(walkDistance(w.points)),
    line: w.points.map(([lng, lat]) => [lng, lat]),
    steps: w.stepsStart != null && stepsEnd != null && stepsEnd >= w.stepsStart ? stepsEnd - w.stepsStart : undefined,
  };
  const all = await loadWalks();
  await saveWalks([walk, ...all]);
  return walk;
}

export function useWalks(countSteps: boolean) {
  const [walks, setWalks] = useState<Walk[] | null>(walkSupported ? null : []);
  const [active, setActiveState] = useState<ActiveWalk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!walkSupported) return;
    const off = onActiveWalk(setActiveState);
    (async () => {
      try {
        const w = await loadActive();
        // The app was closed while recording (the service stops with it): keep what was recorded.
        if (w && !(await Location.hasStartedLocationUpdatesAsync(WALK_TASK))) await finish(w, undefined);
        else setActiveState(w);
        setWalks(await loadWalks());
      } catch (e) {
        console.error('load walks failed', e);
        setError((e as Error).message);
        setWalks([]);
      }
    })();
    return off;
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        setError(t.walk.denied);
        return;
      }
      await setActive({ start: Date.now(), points: [], stepsStart: countSteps ? await todaySteps() : undefined });
      await Location.startLocationUpdatesAsync(WALK_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 3000,
        distanceInterval: 3,
        foregroundService: {
          notificationTitle: t.walk.notifTitle,
          notificationBody: t.walk.notifBody,
          notificationColor: '#0C0C0C',
          killServiceOnDestroy: true,
        },
      });
    } catch (e) {
      console.error('start walk failed', e);
      setError(`${t.walk.failed} ${(e as Error).message}`);
      await setActive(null);
    } finally {
      setBusy(false);
    }
  }, [countSteps]);

  const stop = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (await Location.hasStartedLocationUpdatesAsync(WALK_TASK)) await Location.stopLocationUpdatesAsync(WALK_TASK);
      const w = await loadActive();
      if (w) {
        const walk = await finish(w, countSteps ? await todaySteps() : undefined);
        if (walk) setWalks((cur) => [walk, ...(cur ?? [])]);
        else setError(t.walk.tooShort);
      }
    } catch (e) {
      console.error('stop walk failed', e);
      setError(`${t.walk.failed} ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [countSteps]);

  const remove = useCallback(async (id: string) => {
    try {
      const next = (await loadWalks()).filter((w) => w.id !== id);
      await saveWalks(next);
      setWalks(next);
    } catch (e) {
      console.error('delete walk failed', e);
      setError(`${t.walk.failed} ${(e as Error).message}`);
    }
  }, []);

  return { supported: walkSupported, walks, active, recording: !!active, busy, error, start, stop, remove };
}

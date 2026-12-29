import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { loadActive, metres, onActiveWalk, setActive, syncActive, WALK_TASK, walkSupported, type ActiveWalk, type WalkPoint } from '../lib/walkTask';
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

/** True when this phone has a saved walk or one in progress (users from before the Walk tab was gated). */
export async function hasWalks(): Promise<boolean> {
  return (await loadWalks()).length > 0 || (await loadActive()) != null;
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

/** A recent, accurate fix good enough to be the first point of a walk. */
const SEED_MAX_AGE_MS = 30_000;
const SEED_MAX_ACCURACY_M = 30;
const asSeed = (l: Location.LocationObject | null): WalkPoint | null =>
  l && Date.now() - l.timestamp < SEED_MAX_AGE_MS && (l.coords.accuracy ?? 0) <= SEED_MAX_ACCURACY_M
    ? [Math.round(l.coords.longitude * 1e5) / 1e5, Math.round(l.coords.latitude * 1e5) / 1e5, Date.now()]
    : null;

/**
 * The phone's position while the Walk tab is on screen, for the map dot and so GPS is already
 * warm when a walk starts. Never asks for anything: the permission and Google's "turn on location
 * accuracy" dialog only appear from `start()`. (watchPositionAsync shows that dialog by default,
 * and closing it brings the app back to the foreground, which used to start the watch again.)
 */
export function useMyPosition(enabled: boolean) {
  const [pos, setPos] = useState<Location.LocationObject | null>(null);
  const [granted, setGranted] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!walkSupported || !enabled || granted || !foreground) return;
    (async () => {
      try {
        if ((await Location.getForegroundPermissionsAsync()).granted) setGranted(true);
      } catch (e) {
        console.error('location permission failed', e);
      }
    })();
  }, [enabled, granted, foreground]);

  useEffect(() => {
    if (!enabled || !granted || !foreground) return;
    let sub: Location.LocationSubscription | undefined;
    let dead = false;
    Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })
      .then((l) => !dead && l && setPos((p) => p ?? l))
      .catch((e) => console.error('last position failed', e));
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 2, mayShowUserSettingsDialog: false }, setPos)
      .then((s) => (dead ? s.remove() : (sub = s)))
      .catch((e) => console.error('watch position failed', e));
    return () => {
      dead = true;
      sub?.remove();
    };
  }, [enabled, granted, foreground]);

  return { pos, granted, setGranted };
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

  // While recording, also pick up points written by the location task from storage.
  const recording = !!active;
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => syncActive().catch((e) => console.error('sync walk failed', e)), 3000);
    return () => clearInterval(id);
  }, [recording]);

  /** `here` is the latest on-screen position: if it is fresh it becomes the first point at once. */
  const start = useCallback(async (here?: Location.LocationObject | null, onGranted?: () => void) => {
    setError(null);
    setBusy(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        setError(t.walk.denied);
        return;
      }
      onGranted?.();
      // Location off or low accuracy: Android offers to fix it. Saying no is fine if GPS is on anyway.
      if (Platform.OS === 'android') await Location.enableNetworkProviderAsync().catch(() => {});
      if (!(await Location.hasServicesEnabledAsync())) {
        setError(t.walk.locationOff);
        return;
      }
      const seed = asSeed(here ?? null) ?? asSeed(await Location.getLastKnownPositionAsync({ maxAge: SEED_MAX_AGE_MS }).catch(() => null));
      await setActive({ start: Date.now(), points: seed ? [seed] : [], stepsStart: countSteps ? await todaySteps() : undefined });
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

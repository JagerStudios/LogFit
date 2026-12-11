import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

/**
 * Walk recording. Location points arrive in a background task (an Android foreground service with
 * a notification), so recording keeps going with the screen off. Points stay on this phone.
 */
export const WALK_TASK = 'logfit-walk';
const ACTIVE_KEY = 'logfit:walk:active:v1';

/** [lng, lat, time ms] — rounded to ~1 m. */
export type WalkPoint = [number, number, number];

export interface ActiveWalk {
  start: number;
  points: WalkPoint[];
  /** Today's step count when the walk started (if the step counter is on). */
  stepsStart?: number;
}

export const walkSupported = Platform.OS === 'android' || Platform.OS === 'ios';

const MAX_ACCURACY_M = 30; // ignore fixes worse than this
const FIRST_ACCURACY_M = 50; // the first point may be rougher, so the route starts right away
const MAX_SPEED_MS = 12; // ignore jumps faster than a sprint

let active: ActiveWalk | null = null;
const listeners = new Set<(w: ActiveWalk | null) => void>();
const emit = () => listeners.forEach((l) => l(active));

/** Called with the recording in progress (or null) whenever it changes. */
export function onActiveWalk(l: (w: ActiveWalk | null) => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export async function loadActive(): Promise<ActiveWalk | null> {
  if (active) return active;
  const s = await AsyncStorage.getItem(ACTIVE_KEY);
  active = s ? (JSON.parse(s) as ActiveWalk) : null;
  return active;
}

/**
 * Re-reads the recording from storage. The location task may run in a separate JS context
 * (Android can start it headless), whose points this screen would otherwise not see until
 * the walk ends.
 */
export async function syncActive() {
  const s = await AsyncStorage.getItem(ACTIVE_KEY);
  const disk = s ? (JSON.parse(s) as ActiveWalk) : null;
  if (disk && active && disk.start === active.start && disk.points.length > active.points.length) {
    active = disk;
    emit();
  }
}

export async function setActive(w: ActiveWalk | null) {
  active = w;
  if (w) await AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(w));
  else await AsyncStorage.removeItem(ACTIVE_KEY);
  emit();
}

const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

/** Great-circle distance in metres. */
export function metres(a: WalkPoint, b: WalkPoint) {
  const R = 6371e3;
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLng = (b[0] - a[0]) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function addLocations(locs: Location.LocationObject[]) {
  const w = await loadActive();
  if (!w) return;
  const pts = w.points.slice();
  for (const l of locs) {
    if (l.timestamp < w.start) continue;
    if (l.coords.accuracy != null && l.coords.accuracy > (pts.length ? MAX_ACCURACY_M : FIRST_ACCURACY_M)) continue;
    const p: WalkPoint = [r5(l.coords.longitude), r5(l.coords.latitude), l.timestamp];
    const last = pts[pts.length - 1];
    if (last) {
      const dt = (p[2] - last[2]) / 1000;
      if (dt <= 0) continue;
      const d = metres(last, p);
      if (d < 2) continue; // standing still: no new point
      if (d / dt > MAX_SPEED_MS) continue; // GPS jump
    }
    pts.push(p);
  }
  if (pts.length !== w.points.length) await setActive({ ...w, points: pts });
}

if (walkSupported) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(WALK_TASK, async ({ data, error }) => {
    if (error) {
      console.error('walk task error', error.message);
      return;
    }
    if (data?.locations?.length) await addLocations(data.locations).catch((e) => console.error('walk points failed', e));
  });
}

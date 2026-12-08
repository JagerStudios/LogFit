import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

let current = false;
const listeners = new Set<(v: boolean) => void>();
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => {
  current = !!v;
  listeners.forEach((l) => l(current));
});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => {
  current = !!v;
  listeners.forEach((l) => l(current));
});

export const reduceMotionNow = () => current;

export function useReducedMotion() {
  const [v, setV] = useState(current);
  useEffect(() => {
    listeners.add(setV);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v;
}

/** Durations in ms. Kept short on purpose. */
export const DUR = { fast: 140, base: 220, slow: 320 } as const;
export const dur = (ms: number) => (current ? 0 : ms);

let screenReader = false;
AccessibilityInfo.isScreenReaderEnabled?.().then((v) => (screenReader = !!v));
AccessibilityInfo.addEventListener?.('screenReaderChanged', (v) => (screenReader = !!v));
export const screenReaderNow = () => screenReader;

export function useScreenReader() {
  const [v, setV] = useState(screenReader);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled?.().then((x) => setV(!!x));
    const sub = AccessibilityInfo.addEventListener?.('screenReaderChanged', (x) => setV(!!x));
    return () => sub?.remove();
  }, []);
  return v;
}

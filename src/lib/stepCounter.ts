import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { DayKey } from './date';

/** Native side: modules/step-counter (Android). Reads the phone's own hardware step counter, no location. */
interface StepCounterNative {
  isAvailable(): boolean;
  start(): void;
  stop(): void;
  sample(): Promise<Record<DayKey, number>>;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<StepCounterNative>('StepCounter') : null;

/** The app was built with the module (Android only). */
export const stepsSupported = !!native;

/** The phone has a step counter sensor. */
export function hasStepSensor(): boolean {
  return !!native?.isAvailable();
}

// Android 10+ asks for "Physical activity"; older versions grant the sensor without asking.
const needsPermission = Platform.OS === 'android' && Number(Platform.Version) >= 29;

export async function hasStepPermission(): Promise<boolean> {
  return !needsPermission || PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION);
}

export async function requestStepPermission(): Promise<boolean> {
  if (!needsPermission) return true;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION)) === PermissionsAndroid.RESULTS.GRANTED;
}

export function startCounting() {
  native?.start();
}

export function stopCounting() {
  native?.stop();
}

/** Fresh reading; steps per local day since counting started. */
export async function readDailySteps(): Promise<Record<DayKey, number>> {
  return native ? native.sample() : {};
}

export function openAppSettings() {
  Linking.openSettings().catch((e) => console.error('open settings failed', e));
}

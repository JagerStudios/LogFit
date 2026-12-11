import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type MediaSaverNative = {
  isAvailable(): boolean;
  saveImage(fileUri: string, name: string, mime: string): Promise<string>;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<MediaSaverNative>('MediaSaver') : null;

/** True on Android 10+ builds that include the module (no storage permission needed there). */
export const canSaveToGallery = !!native?.isAvailable();

/** Copies an image file into Pictures/LogFit. Returns the new gallery content URI. */
export function saveToGallery(fileUri: string, name: string, mime: string): Promise<string> {
  if (!native) return Promise.reject(new Error('Saving to the gallery is not available on this device'));
  return native.saveImage(fileUri, name, mime);
}

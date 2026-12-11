import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from '../lib/supabase';

export interface Profile {
  id: string;
  username: string | null;
  avatarPath: string | null;
  instagram: string | null;
  /** Only ever present for the signed-in user's own profile. */
  birthDate?: string | null;
  /** Own profile only: accepted consent version, null if never accepted. */
  consentVersion?: number | null;
}

export const USERNAME_RE = /^[A-Za-z0-9_.]{3,20}$/;
export const INSTAGRAM_RE = /^[A-Za-z0-9_.]{1,30}$/;

export const isComplete = (p: Profile | null) => !!p && !!p.username && !!p.birthDate;

export const avatarUrl = (path: string | null | undefined) =>
  path ? supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl : null;

export async function fetchMyProfile(userId: string): Promise<Profile> {
  const [pub, priv, ig] = await Promise.all([
    supabase.from('profiles').select('id, username, avatar_path').eq('id', userId).single(),
    supabase.from('profile_private').select('birth_date, consent_version').eq('id', userId).single(),
    // Instagram is friends-only, so it is not selectable from profiles.
    supabase.rpc('instagram_of', { ids: [userId] }),
  ]);
  if (pub.error) throw pub.error;
  if (priv.error) throw priv.error;
  if (ig.error) throw ig.error;
  return {
    id: pub.data.id,
    username: pub.data.username,
    avatarPath: pub.data.avatar_path,
    instagram: (ig.data as { instagram: string }[])[0]?.instagram ?? null,
    birthDate: priv.data.birth_date,
    consentVersion: priv.data.consent_version,
  };
}

/** Records that the user accepted the terms, privacy policy and health-data consent. */
export async function saveConsent(userId: string, version: number) {
  const { error } = await supabase
    .from('profile_private')
    .update({ consent_version: version, consented_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) throw error;
}

export class UsernameTakenError extends Error {}

export async function saveMyProfile(
  userId: string,
  patch: { username?: string; instagram?: string | null; avatarPath?: string | null; birthDate?: string },
) {
  const pub: Record<string, unknown> = {};
  if (patch.username !== undefined) pub.username = patch.username;
  if (patch.instagram !== undefined) pub.instagram = patch.instagram;
  if (patch.avatarPath !== undefined) pub.avatar_path = patch.avatarPath;
  if (Object.keys(pub).length) {
    const { error } = await supabase.from('profiles').update(pub).eq('id', userId);
    if (error?.code === '23505') throw new UsernameTakenError('Username taken');
    if (error) throw error;
  }
  if (patch.birthDate !== undefined) {
    const { error } = await supabase.from('profile_private').update({ birth_date: patch.birthDate }).eq('id', userId);
    if (error) throw error;
  }
}

/** Square-crops (done by the picker), shrinks to 256 px JPEG and uploads. Returns the storage path. */
export async function uploadAvatar(userId: string, localUri: string, previousPath?: string | null): Promise<string> {
  const ref = await ImageManipulator.manipulate(localUri).resize({ width: 256, height: 256 }).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const bytes = Platform.OS === 'web' ? await (await fetch(out.uri)).arrayBuffer() : await new File(out.uri).arrayBuffer();
  // New name per upload so cached old images never show up.
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw error;
  if (previousPath) {
    const { error: rmError } = await supabase.storage.from('avatars').remove([previousPath]);
    if (rmError) console.error('Old avatar not removed', rmError);
  }
  return path;
}

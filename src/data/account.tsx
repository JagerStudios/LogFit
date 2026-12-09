import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { CLOUD, supabase } from '../lib/supabase';
import { CONSENT_VERSION } from '../config';
import { fetchMyProfile, isComplete, type Profile } from './profile';
import { startSync, stopSyncAndWipe, syncNow } from './sync';

interface Account {
  userId: string;
  profile: Profile;
  setProfile: (p: Profile) => void;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const Ctx = createContext<Account | null>(null);
/** null on the web demo (no accounts). */
export const useAccount = () => useContext(Ctx);

const cacheKey = (uid: string) => `logfit:profile:${uid}`;

export type GateState =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  | { kind: 'error'; error: Error; retry: () => void }
  | { kind: 'consent'; userId: string; profile: Profile; done: (p: Profile) => void; decline: () => Promise<void> }
  | { kind: 'onboarding'; userId: string; profile: Profile; done: (p: Profile) => void }
  | { kind: 'ready' };

/**
 * Decides what to show: sign-in, profile setup, or the app.
 * `renderGate` draws the non-app states; `children` is the app.
 */
export function AccountGate({ renderGate, children }: { renderGate: (s: GateState) => React.ReactNode; children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  const uid = session?.user.id;

  useEffect(() => {
    supabase.auth.getSession().then(
      ({ data }) => setSession(data.session),
      (e) => {
        console.error('getSession failed', e);
        setSession(null);
      },
    );
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const setProfile = useCallback((p: Profile) => {
    setProfileState(p);
    AsyncStorage.setItem(cacheKey(p.id), JSON.stringify(p)).catch((e) => console.error('profile cache failed', e));
  }, []);

  // Load the profile; fall back to the cached copy when offline.
  useEffect(() => {
    setProfileState(null);
    setError(null);
    if (!uid) return;
    let cancelled = false;
    fetchMyProfile(uid).then(
      (p) => !cancelled && setProfile(p),
      async (e) => {
        console.error('fetchMyProfile failed', e);
        const cached = await AsyncStorage.getItem(cacheKey(uid));
        if (cancelled) return;
        if (cached) setProfileState(JSON.parse(cached));
        else setError(e instanceof Error ? e : new Error(String(e)));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [uid, attempt, setProfile]);

  const consented = (profile?.consentVersion ?? 0) >= CONSENT_VERSION;
  const ready = !!uid && consented && isComplete(profile);

  useEffect(() => {
    if (!ready || !uid) return;
    startSync(uid).catch((e) => console.error('sync failed', e));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncNow().catch((e) => console.error('sync failed', e)));
    return () => sub.remove();
  }, [ready, uid]);

  const signOut = useCallback(async () => {
    await stopSyncAndWipe(); // throws if unpushed edits can't be uploaded; nothing is lost then
    if (uid) await AsyncStorage.removeItem(cacheKey(uid));
    const { error: e } = await supabase.auth.signOut();
    if (e) throw e;
  }, [uid]);

  // Deletes the avatar file, then the account (the database cascades to every row), then local data.
  const deleteAccount = useCallback(async () => {
    if (!uid) return;
    const { data: files, error: listError } = await supabase.storage.from('avatars').list(uid);
    if (listError) throw listError;
    if (files.length) {
      const { error: rmError } = await supabase.storage.from('avatars').remove(files.map((f) => `${uid}/${f.name}`));
      if (rmError) throw rmError;
    }
    const { error: rpcError } = await supabase.rpc('delete_my_account');
    if (rpcError) throw rpcError;
    await stopSyncAndWipe({ upload: false });
    await AsyncStorage.removeItem(cacheKey(uid));
    // The user no longer exists, so the server may reject this; the local session is cleared either way.
    const { error: e } = await supabase.auth.signOut({ scope: 'local' });
    if (e) console.error('local sign-out after deletion failed', e);
  }, [uid]);

  if (!CLOUD) return <>{children}</>;
  if (session === undefined) return <>{renderGate({ kind: 'loading' })}</>;
  if (!session || !uid) return <>{renderGate({ kind: 'signedOut' })}</>;
  if (error) return <>{renderGate({ kind: 'error', error, retry: () => setAttempt((n) => n + 1) })}</>;
  if (!profile) return <>{renderGate({ kind: 'loading' })}</>;
  if (!consented) {
    const decline = async () => {
      await AsyncStorage.removeItem(cacheKey(uid));
      const { error: e } = await supabase.auth.signOut();
      if (e) throw e;
    };
    return <>{renderGate({ kind: 'consent', userId: uid, profile, done: setProfile, decline })}</>;
  }
  if (!ready) return <>{renderGate({ kind: 'onboarding', userId: uid, profile, done: setProfile })}</>;
  return <Ctx.Provider value={{ userId: uid, profile, setProfile, signOut, deleteAccount }}>{children}</Ctx.Provider>;
}

import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type Provider = 'google' | 'apple';

/**
 * OAuth in the system browser (PKCE). Works the same on Android and iOS without
 * registering the app's signing certificate with Google.
 * Returns false if the user closed the browser.
 */
export async function signInWith(provider: Provider): Promise<boolean> {
  if (Platform.OS === 'web') {
    // Full-page redirect; supabase-js reads the returned code on load.
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.href.split(/[?#]/)[0] } });
    if (error) throw error;
    return true;
  }
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return false;
  const url = new URL(res.url);
  const params = new URLSearchParams(url.hash.replace(/^#/, ''));
  url.searchParams.forEach((v, k) => params.set(k, v));
  const failure = params.get('error_description') ?? params.get('error');
  if (failure) throw new Error(failure);
  const code = params.get('code');
  if (!code) throw new Error('Sign-in did not return a code.');
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return true;
}

/** Dev-only: email + password test account (see .env.local). */
export async function signInWithPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

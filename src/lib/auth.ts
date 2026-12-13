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

/** Username + password accounts use a stand-in address on this domain; nothing is mailed to it. */
export const PASSWORD_DOMAIN = 'u.jagerstudios.com';
export const MIN_PASSWORD = 8;

export class AuthError extends Error {
  constructor(public code: 'taken' | 'wrong' | 'badName' | 'short') {
    super(code);
  }
}

/** Sign in with a username (or, for older test accounts, an email address) and password. */
export async function signInWithPassword(login: string, password: string) {
  const name = login.trim();
  let email = name.includes('@') ? name : null;
  if (!email) {
    const { data, error } = await supabase.rpc('login_email', { name });
    if (error) throw error;
    email = (data as string | null) ?? `${name.toLowerCase()}@${PASSWORD_DOMAIN}`;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.code === 'invalid_credentials') throw new AuthError('wrong');
  if (error) throw error;
}

/** Creates a username + password account and signs in. */
export async function signUpWithPassword(username: string, password: string) {
  const name = username.trim();
  if (!/^[A-Za-z0-9_.]{3,20}$/.test(name)) throw new AuthError('badName');
  if (password.length < MIN_PASSWORD) throw new AuthError('short');
  const { data: free, error: fe } = await supabase.rpc('username_available', { name });
  if (fe) throw fe;
  if (!free) throw new AuthError('taken');
  // The username goes in as metadata; the sign-up trigger puts it on the profile.
  const { data, error } = await supabase.auth.signUp({ email: `${name.toLowerCase()}@${PASSWORD_DOMAIN}`, password, options: { data: { username: name } } });
  if (error?.code === 'user_already_exists') throw new AuthError('taken');
  if (error) throw error;
  if (!data.session) throw new Error('Sign-up needs email confirmation turned off in Supabase Auth.');
}

import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE } from '../config';

/**
 * Accounts + sync. Off for the published web build (an offline demo);
 * on for the phone apps and for the local web dev server, to test sign-in and profiles.
 */
export const CLOUD = Platform.OS !== 'web' || __DEV__;
const WEB = Platform.OS === 'web';

export const supabase = createClient(SUPABASE.url, SUPABASE.key, {
  auth: {
    storage: AsyncStorage,
    persistSession: CLOUD,
    autoRefreshToken: CLOUD,
    // Web signs in with a full-page redirect and picks the code up from the URL.
    detectSessionInUrl: WEB,
    flowType: 'pkce',
  },
});

// Refresh tokens only while the app is in the foreground.
if (CLOUD && !WEB) {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}

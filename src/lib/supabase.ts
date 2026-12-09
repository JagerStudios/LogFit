import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE } from '../config';

/** The web build is an offline demo: no accounts, no sync. */
export const CLOUD = Platform.OS !== 'web';

export const supabase = createClient(SUPABASE.url, SUPABASE.key, {
  auth: {
    storage: AsyncStorage,
    persistSession: CLOUD,
    autoRefreshToken: CLOUD,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// Refresh tokens only while the app is in the foreground.
if (CLOUD) {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}

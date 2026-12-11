import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { DayKey } from '../lib/date';
import { useAccount } from './account';

/** Every call below is checked on the server (private.admins); this flag only decides whether to show the panel. */
export function useIsAdmin(): boolean {
  const account = useAccount();
  const uid = account?.userId;
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    if (!uid) {
      setAdmin(false);
      return;
    }
    supabase
      .rpc('admin_check')
      .then(({ data, error }) => {
        if (error) console.error('admin_check failed', error);
        if (live) setAdmin(data === true);
      });
    return () => {
      live = false;
    };
  }, [uid]);
  return admin;
}

export interface AdminUser {
  id: string;
  email: string | null;
  provider: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  username: string | null;
  avatarPath: string | null;
  instagram: string | null;
  birthDate: string | null;
  consentVersion: number | null;
  daysLogged: number;
  lastEntry: string | null;
  friends: number;
}

export async function adminUsers(): Promise<AdminUser[]> {
  const { data, error } = await supabase.rpc('admin_users');
  if (error) throw error;
  return (data as Record<string, unknown>[]).map((r) => ({
    id: r.id as string,
    email: (r.email as string) ?? null,
    provider: (r.provider as string) ?? null,
    createdAt: r.created_at as string,
    lastSignInAt: (r.last_sign_in_at as string) ?? null,
    username: (r.username as string) ?? null,
    avatarPath: (r.avatar_path as string) ?? null,
    instagram: (r.instagram as string) ?? null,
    birthDate: (r.birth_date as string) ?? null,
    consentVersion: (r.consent_version as number) ?? null,
    daysLogged: Number(r.days_logged ?? 0),
    lastEntry: (r.last_entry as string) ?? null,
    friends: Number(r.friends ?? 0),
  }));
}

export interface AdminEntry {
  date: DayKey;
  weightKg: number | null;
  kcal: number | null;
  steps: number | null;
  sport: string | null;
  sportName: string | null;
  sportMinutes: number | null;
}

export async function adminEntries(userId: string): Promise<AdminEntry[]> {
  const { data, error } = await supabase.rpc('admin_entries', { target: userId });
  if (error) throw error;
  return (data as Record<string, unknown>[]).map((r) => ({
    date: r.date as string,
    weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
    kcal: (r.kcal as number) ?? null,
    steps: (r.steps as number) ?? null,
    sport: (r.sport as string) ?? null,
    sportName: (r.sport_name as string) ?? null,
    sportMinutes: (r.sport_minutes as number) ?? null,
  }));
}

export async function adminDeleteEntry(userId: string, date: DayKey) {
  const { error } = await supabase.rpc('admin_delete_entry', { target: userId, day: date });
  if (error) throw error;
}

/** Removes the user's avatar files, then the account (which cascades to all their data). */
export async function adminDeleteUser(userId: string) {
  const { data: files, error: le } = await supabase.storage.from('avatars').list(userId);
  if (le) throw le;
  if (files?.length) {
    const { error: re } = await supabase.storage.from('avatars').remove(files.map((f) => `${userId}/${f.name}`));
    if (re) throw re;
  }
  const { error } = await supabase.rpc('admin_delete_user', { target: userId });
  if (error) throw error;
}

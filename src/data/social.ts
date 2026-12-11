import { supabase } from '../lib/supabase';
import type { DayEntry } from './types';
import type { DayKey } from '../lib/date';
import { fromRow } from './sync';

/** Someone's profile. `instagram` is only filled in for yourself and accepted friends. */
export interface PublicProfile {
  id: string;
  username: string | null;
  avatarPath: string | null;
  instagram: string | null;
}

export type Relation = 'friend' | 'incoming' | 'outgoing';

export interface Friendship {
  other: PublicProfile;
  relation: Relation;
  since: string;
}

export interface FeedItem {
  userId: string;
  username: string | null;
  avatarPath: string | null;
  date: DayKey;
  weightKg: number | null;
  kcal: number | null;
  steps: number | null;
  sport: DayEntry['sport'] | null;
  sportName: string | null;
  sportMinutes: number | null;
  updatedAt: string;
  likes: number;
  liked: boolean;
}

type ProfileRow = { id: string; username: string | null; avatar_path: string | null };
const toProfile = (r: ProfileRow, instagram: string | null = null): PublicProfile => ({ id: r.id, username: r.username, avatarPath: r.avatar_path, instagram });

/** Instagram handles the server lets us see (own + accepted friends). */
async function instagramOf(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc('instagram_of', { ids });
  if (error) throw error;
  return new Map((data as { id: string; instagram: string }[]).map((r) => [r.id, r.instagram]));
}

/** Usernames starting with `q`. LIKE wildcards in the query are escaped. */
export async function searchUsers(q: string, me: string): Promise<PublicProfile[]> {
  const clean = q.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_.]/g, '');
  if (clean.length < 2) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, avatar_path')
    .ilike('username', `${clean.replace(/[_%\\]/g, (c) => `\\${c}`)}%`)
    .neq('id', me)
    .order('username')
    .limit(20);
  if (error) throw error;
  return (data as ProfileRow[]).map((r) => toProfile(r));
}

/** Everyone with a username, newest first; pass the last item's createdAt to page. */
export async function listUsers(me: string, before?: string): Promise<(PublicProfile & { createdAt: string })[]> {
  let q = supabase.from('profiles').select('id, username, avatar_path, created_at').not('username', 'is', null).neq('id', me).order('created_at', { ascending: false }).limit(30);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  if (error) throw error;
  return (data as (ProfileRow & { created_at: string })[]).map((r) => ({ ...toProfile(r), createdAt: r.created_at }));
}

export async function fetchFriendships(me: string): Promise<Friendship[]> {
  const { data, error } = await supabase.from('friendships').select('requester, addressee, status, created_at');
  if (error) throw error;
  const rows = data as { requester: string; addressee: string; status: 'pending' | 'accepted'; created_at: string }[];
  const ids = rows.map((r) => (r.requester === me ? r.addressee : r.requester));
  if (!ids.length) return [];
  const [{ data: profs, error: pe }, ig] = await Promise.all([supabase.from('profiles').select('id, username, avatar_path').in('id', ids), instagramOf(ids)]);
  if (pe) throw pe;
  const byId = new Map((profs as ProfileRow[]).map((p) => [p.id, toProfile(p, ig.get(p.id) ?? null)]));
  return rows
    .map((r) => {
      const otherId = r.requester === me ? r.addressee : r.requester;
      const relation: Relation = r.status === 'accepted' ? 'friend' : r.requester === me ? 'outgoing' : 'incoming';
      return { other: byId.get(otherId) ?? { id: otherId, username: null, avatarPath: null, instagram: null }, relation, since: r.created_at };
    })
    .sort((a, b) => (a.other.username ?? '').localeCompare(b.other.username ?? ''));
}

export async function sendRequest(to: string) {
  const { error } = await supabase.from('friendships').insert({ addressee: to });
  if (error) throw error;
}

export async function acceptRequest(from: string, me: string) {
  const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('requester', from).eq('addressee', me);
  if (error) throw error;
}

/** Declines, cancels or unfriends: removes the row whichever side created it. */
export async function removeFriendship(other: string, me: string) {
  const { error } = await supabase
    .from('friendships')
    .delete()
    .or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`);
  if (error) throw error;
}

type FeedRow = {
  user_id: string; username: string | null; avatar_path: string | null; date: string;
  weight_kg: number | string | null; kcal: number | null; steps: number | null; sport: DayEntry['sport'] | null;
  sport_name: string | null; sport_minutes: number | null; updated_at: string; likes: number | string; liked: boolean;
};

export async function fetchFeed(before?: string): Promise<FeedItem[]> {
  const { data, error } = await supabase.rpc('feed', { before: before ?? null, lim: 40 });
  if (error) throw error;
  return (data as FeedRow[]).map(toFeedItem);
}

/** One person's logged days, newest first (yours, or an accepted friend's). Pass the last date to page. */
export async function fetchUserLog(userId: string, before?: DayKey): Promise<FeedItem[]> {
  const { data, error } = await supabase.rpc('user_log', { target: userId, before: before ?? null, lim: 30 });
  if (error) throw error;
  return (data as FeedRow[]).map(toFeedItem);
}

/** Who liked a day, newest like first. */
export async function fetchLikers(entryUser: string, date: DayKey): Promise<PublicProfile[]> {
  const { data, error } = await supabase.from('likes').select('liker, created_at').eq('entry_user', entryUser).eq('entry_date', date).order('created_at', { ascending: false });
  if (error) throw error;
  const ids = (data as { liker: string }[]).map((r) => r.liker);
  if (!ids.length) return [];
  const { data: profs, error: pe } = await supabase.from('profiles').select('id, username, avatar_path').in('id', ids);
  if (pe) throw pe;
  const byId = new Map((profs as ProfileRow[]).map((r) => [r.id, toProfile(r)]));
  return ids.map((id) => byId.get(id)).filter((p): p is PublicProfile => !!p);
}

function toFeedItem(r: FeedRow): FeedItem {
  return ({
    userId: r.user_id,
    username: r.username,
    avatarPath: r.avatar_path,
    date: r.date,
    weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
    kcal: r.kcal,
    steps: r.steps,
    sport: r.sport,
    sportName: r.sport_name,
    sportMinutes: r.sport_minutes,
    updatedAt: r.updated_at,
    likes: Number(r.likes),
    liked: r.liked,
  });
}

export async function setLike(entryUser: string, date: DayKey, on: boolean, me: string) {
  const q = on
    ? supabase.from('likes').insert({ entry_user: entryUser, entry_date: date })
    : supabase.from('likes').delete().eq('entry_user', entryUser).eq('entry_date', date).eq('liker', me);
  const { error } = await q;
  if (error) throw error;
}

/** Entries (own + accepted friends', per RLS) for the given users between two dates. */
export async function fetchEntries(userIds: string[], from: DayKey, to: DayKey): Promise<Record<string, Record<DayKey, DayEntry>>> {
  const out: Record<string, Record<DayKey, DayEntry>> = {};
  if (!userIds.length) return out;
  const { data, error } = await supabase
    .from('entries')
    .select('user_id, date, weight_kg, kcal, steps, sport, sport_name, sport_minutes, deleted, updated_at')
    .in('user_id', userIds)
    .gte('date', from)
    .lte('date', to)
    .eq('deleted', false)
    .limit(5000);
  if (error) throw error;
  for (const r of data as (Parameters<typeof fromRow>[0] & { user_id: string })[]) (out[r.user_id] ??= {})[r.date] = fromRow(r);
  return out;
}

/** Latest weight on or before `to`. */
export async function fetchLatestWeight(userId: string): Promise<{ date: DayKey; kg: number } | null> {
  const { data, error } = await supabase
    .from('entries')
    .select('date, weight_kg')
    .eq('user_id', userId)
    .eq('deleted', false)
    .not('weight_kg', 'is', null)
    .order('date', { ascending: false })
    .limit(1);
  if (error) throw error;
  const r = (data as { date: string; weight_kg: number | string }[])[0];
  return r ? { date: r.date, kg: Number(r.weight_kg) } : null;
}

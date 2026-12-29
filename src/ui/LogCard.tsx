import React, { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { fetchLikers, fetchUserLog, setLike, type FeedItem, type PublicProfile } from '../data/social';
import type { Goals } from '../data/types';
import { useStore } from '../data/store';
import { dayLabel, toKey, type DayKey } from '../lib/date';
import { DECIMAL_SEP, fmtInt, fmtWeight } from '../lib/format';
import { t } from '../i18n';
import { Avatar } from './Avatar';
import { IconHeart, IconKcal, IconShoe, IconSport, IconWeight } from './Icons';
import { Sheet } from './Sheet';
import { Txt } from './Txt';
import { useTheme, O } from './theme';

/** "Today, 08:24" when it was logged that same day, otherwise just the day. */
const when = (it: FeedItem) => {
  const d = new Date(it.updatedAt);
  const day = dayLabel(it.date);
  return toKey(d) === it.date ? `${day}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : day;
};

interface StatItem {
  Icon: typeof IconKcal;
  value: string;
  label: string;
  /** Inside the goal: the number turns green. Missing a goal isn't marked. */
  good?: boolean;
}

/** Only what was logged, in the order of the Today form. */
function statsOf(it: FeedItem, g: Goals): StatItem[] {
  const out: StatItem[] = [];
  if (it.kcal != null) out.push({ Icon: IconKcal, value: fmtInt(it.kcal), label: t.units.kcal, good: it.kcal <= g.kcalMax });
  if (it.steps != null) out.push({ Icon: IconShoe, value: fmtInt(it.steps), label: t.units.steps, good: it.steps >= g.stepsMin });
  if (it.sport === 'weights' || it.sport === 'other')
    out.push({
      Icon: IconSport,
      value: it.sport === 'weights' ? t.today.sportWeights : it.sportName || t.today.sportOther,
      label: it.sportMinutes ? `${it.sportMinutes} ${t.units.min}` : t.logs.workout,
    });
  if (it.weightKg != null) out.push({ Icon: IconWeight, value: fmtWeight(it.weightKg).replace('.', DECIMAL_SEP), label: t.units.kg });
  return out;
}

/**
 * One logged day as a card: who, when, what was logged, and a button to cheer. `showWho` is off
 * on a person's own profile, where every day is theirs and a plain row is enough.
 */
export const LogCard = memo(function LogCard({
  it,
  mine,
  showWho = true,
  onLike,
  onLikers,
}: {
  it: FeedItem;
  mine: boolean;
  showWho?: boolean;
  onLike: (it: FeedItem) => void;
  onLikers: (it: FeedItem) => void;
}) {
  const th = useTheme();
  const { settings } = useStore();
  const stats = statsOf(it, settings.goals);
  const who = mine ? t.profile.you : `@${it.username ?? '?'}`;
  const summary = stats.map((s) => `${s.value} ${s.label}`).join(', ');
  return (
    <View
      style={
        showWho
          ? { borderWidth: 1, borderColor: th.a(O.line), borderRadius: 16, padding: 16, marginBottom: 12, gap: 16 }
          : { borderBottomWidth: 1, borderBottomColor: th.a(O.ghost), paddingVertical: 16, gap: 12 }
      }
    >
      <View accessible accessibilityLabel={`${showWho ? `${who}, ` : ''}${when(it)}: ${summary}`} style={{ gap: showWho ? 16 : 12 }}>
        {showWho ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar path={it.avatarPath} name={it.username} size={40} />
            <View style={{ flex: 1 }}>
              <Txt size={15} weight="medium" numberOfLines={1}>
                {who}
              </Txt>
              <Txt size={13} opacity={O.muted} num>
                {when(it)}
              </Txt>
            </View>
          </View>
        ) : (
          <Txt size={13} opacity={O.muted} num>
            {when(it)}
          </Txt>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
          {stats.map((s, i) => (
            // A long sport name gets the whole row.
            <View key={i} style={{ width: s.value.length > 10 ? '100%' : '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 }}>
              <View style={{ width: 18 }}>
                <s.Icon size={18} color={th.a(O.muted)} />
              </View>
              <Txt size={17} color={s.good ? th.green : th.fg} num numberOfLines={1} style={{ flexShrink: 1 }}>
                {s.value}
                <Txt size={13} opacity={O.muted}>
                  {' '}
                  {s.label}
                </Txt>
              </Txt>
            </View>
          ))}
        </View>
      </View>

      {/* Your own days can't be cheered: they only show who did. */}
      {(!mine || it.likes > 0) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {!mine && (
            <Pressable
              onPress={() => onLike(it)}
              accessibilityRole="button"
              accessibilityLabel={it.liked ? t.logs.unlike : t.logs.like}
              accessibilityState={{ selected: it.liked }}
              hitSlop={4}
              style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: th.a(O.line), backgroundColor: it.liked ? th.a(O.ghost) : 'transparent' }}
            >
              <IconHeart size={16} filled={it.liked} color={it.liked ? th.red : th.fg} />
              <Txt size={14} weight="medium">
                {it.liked ? t.logs.liked : t.logs.like}
              </Txt>
            </Pressable>
          )}
          {it.likes > 0 && (
            <Pressable
              onPress={() => onLikers(it)}
              accessibilityRole="button"
              accessibilityHint={t.logs.likedBy}
              hitSlop={4}
              style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}
            >
              {mine && <IconHeart size={16} filled color={th.red} />}
              <Txt size={13} opacity={O.muted} num numberOfLines={1}>
                {t.logs.likes(it.likes)}
              </Txt>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
});

/** Bottom sheet listing who liked a day. */
export function LikersSheet({ day, onClose }: { day: { userId: string; date: DayKey } | null; onClose: () => void }) {
  const th = useTheme();
  const [people, setPeople] = useState<PublicProfile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const userId = day?.userId;
  const date = day?.date;
  useEffect(() => {
    if (!userId || !date) return;
    let live = true;
    setPeople(null);
    setErr(null);
    fetchLikers(userId, date)
      .then((p) => live && setPeople(p))
      .catch((e) => {
        console.error('fetchLikers failed', e);
        if (live) setErr(`${t.logs.failed} ${(e as Error).message}`);
      });
    return () => {
      live = false;
    };
  }, [userId, date]);

  return (
    <Sheet visible={!!day} onClose={onClose} title={t.logs.likedBy}>
      {err ? (
        <Txt size={13} color={th.red} selectable>
          {err}
        </Txt>
      ) : people === null ? (
        <ActivityIndicator color={th.a(O.muted)} />
      ) : people.length === 0 ? (
        <Txt size={14} opacity={O.muted}>
          {t.logs.noLikes}
        </Txt>
      ) : (
        <View>
          {people.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
              <Avatar path={p.avatarPath} name={p.username} size={36} />
              <Txt size={15} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                @{p.username ?? '?'}
              </Txt>
              <IconHeart size={14} filled color={th.red} />
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Optimistic like toggling for a list of log items. */
export function useLikeToggle(setItems: React.Dispatch<React.SetStateAction<FeedItem[] | null>>, me: string | undefined, setLike: (u: string, d: DayKey, on: boolean, me: string) => Promise<void>) {
  return React.useCallback(
    async (it: FeedItem) => {
      if (!me || it.userId === me) return; // no liking your own days
      const on = !it.liked;
      const patch = (liked: boolean, delta: number) =>
        setItems((cur) => cur?.map((x) => (x.userId === it.userId && x.date === it.date ? { ...x, liked, likes: x.likes + delta } : x)) ?? cur);
      patch(on, on ? 1 : -1);
      try {
        await setLike(it.userId, it.date, on, me);
      } catch (e) {
        console.error('setLike failed', e);
        patch(!on, on ? -1 : 1);
      }
    },
    [setItems, me, setLike],
  );
}

/**
 * One person's log as a plain list (for use inside a ScrollView), with likes, likers and paging.
 * Reloads when `userId` or `reloadKey` changes.
 */
export function UserLog({ userId, me, reloadKey }: { userId: string; me: string | undefined; reloadKey?: number }) {
  const th = useTheme();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [paging, setPaging] = useState(false);
  const [likers, setLikers] = useState<FeedItem | null>(null);
  const toggleLike = useLikeToggle(setItems, me, setLike);
  const openLikers = React.useCallback((it: FeedItem) => setLikers(it), []);

  useEffect(() => {
    let live = true;
    setErr(null);
    fetchUserLog(userId)
      .then((r) => {
        if (!live) return;
        setItems(r);
        setMore(r.length >= 30);
      })
      .catch((e) => {
        console.error('fetchUserLog failed', e);
        if (live) setErr(`${t.logs.failed} ${(e as Error).message}`);
      });
    return () => {
      live = false;
    };
  }, [userId, reloadKey]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last || paging) return;
    setPaging(true);
    try {
      const r = await fetchUserLog(userId, last.date);
      setItems((cur) => [...(cur ?? []), ...r]);
      setMore(r.length >= 30);
    } catch (e) {
      console.error('fetchUserLog page failed', e);
      setErr(`${t.logs.failed} ${(e as Error).message}`);
    } finally {
      setPaging(false);
    }
  };

  return (
    <View>
      {err ? (
        <Txt size={13} color={th.red} selectable>
          {err}
        </Txt>
      ) : items === null ? (
        <ActivityIndicator color={th.a(O.muted)} />
      ) : items.length === 0 ? (
        <Txt size={14} opacity={O.muted}>
          {t.logs.none}
        </Txt>
      ) : (
        items.map((it) => <LogCard key={it.date} it={it} mine={it.userId === me} showWho={false} onLike={toggleLike} onLikers={openLikers} />)
      )}
      {more && !err && (
        <Pressable onPress={loadMore} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          {paging ? (
            <ActivityIndicator color={th.a(O.muted)} />
          ) : (
            <Txt size={14} weight="medium" style={{ textDecorationLine: 'underline' }}>
              {t.logs.loadMore}
            </Txt>
          )}
        </Pressable>
      )}
      <LikersSheet day={likers && { userId: likers.userId, date: likers.date }} onClose={() => setLikers(null)} />
    </View>
  );
}

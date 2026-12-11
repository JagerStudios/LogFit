import React, { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { fetchLikers, fetchUserLog, setLike, type FeedItem, type PublicProfile } from '../data/social';
import type { Goals } from '../data/types';
import { useStore } from '../data/store';
import { shortDate, toKey, todayKey, type DayKey } from '../lib/date';
import { DECIMAL_SEP, fmtInt, fmtWeight } from '../lib/format';
import { t } from '../i18n';
import { Avatar } from './Avatar';
import { IconHeart } from './Icons';
import { Sheet } from './Sheet';
import { Txt } from './Txt';
import { useTheme, O, type Theme } from './theme';

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' });

/** "08:24" today, "Dec 10 08:24" before. */
const stamp = (iso: string) => {
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const k = toKey(d);
  return k === todayKey() ? hm : `${shortDate(k)} ${hm}`;
};

// Column widths as flex weights: kg, kcal, steps, workout.
const COLS = [0.9, 1, 1.1, 1.5];

function cells(it: FeedItem, th: Theme, g: Goals) {
  const workout =
    it.sport === 'weights' || it.sport === 'other'
      ? `${(it.sport === 'weights' ? t.today.sportWeights : it.sportName || t.today.sportOther).toLowerCase()}${it.sportMinutes ? ` ${it.sportMinutes}${t.units.min}` : ''}`
      : null;
  return [
    { label: t.units.kg, text: it.weightKg != null ? fmtWeight(it.weightKg).replace('.', DECIMAL_SEP) : null },
    { label: t.units.kcal, text: it.kcal != null ? fmtInt(it.kcal) : null, color: it.kcal == null ? undefined : it.kcal > g.kcalMax ? th.red : th.green },
    { label: t.units.steps, text: it.steps != null ? fmtInt(it.steps) : null, color: it.steps == null ? undefined : it.steps < g.stepsMin ? th.red : th.green },
    { label: t.logs.workout, text: workout },
  ];
}

/**
 * One logged day as a small terminal-style table. Tap the heart to like; hold it to see who liked.
 * `showWho` is off on a person's own profile, where every row is theirs.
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
  const cs = cells(it, th, settings.goals);
  const who = `@${it.username ?? '?'}`;
  const summary = cs.filter((c) => c.text).map((c) => `${c.label} ${c.text}`).join(', ');
  const mono = { fontFamily: MONO };
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: th.a(O.ghost), gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt size={12} style={[mono, { flex: 1 }]} numberOfLines={1}>
          <Txt size={12} opacity={O.faint} style={mono}>
            ${' '}
          </Txt>
          {showWho ? (
            <>
              <Txt size={12} style={[mono, { fontWeight: '700' }]}>
                {who}
              </Txt>
              {mine && (
                <Txt size={12} opacity={O.faint} style={mono}>
                  {' '}({t.logs.you})
                </Txt>
              )}
              <Txt size={12} opacity={O.faint} style={mono}>
                {'  '}
              </Txt>
            </>
          ) : null}
          <Txt size={12} opacity={showWho ? O.faint : 1} style={[mono, showWho ? null : { fontWeight: '700' }]}>
            {shortDate(it.date)}
          </Txt>
        </Txt>
        <Txt size={11} opacity={O.faint} style={mono}>
          {!showWho && toKey(new Date(it.updatedAt)) === it.date ? stamp(it.updatedAt).slice(-5) : stamp(it.updatedAt)}
        </Txt>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: th.a(O.line), paddingLeft: 10, gap: 2 }}
          accessible
          accessibilityLabel={`${showWho ? `${who}${mine ? ` (${t.logs.you})` : ''}, ` : ''}${shortDate(it.date)}: ${summary}. ${t.logs.likes(it.likes)}`}
        >
          <View style={{ flexDirection: 'row' }}>
            {cs.map((c, i) => (
              <Txt key={i} size={10} opacity={O.faint} style={[mono, { flex: COLS[i] }]} numberOfLines={1}>
                {c.label}
              </Txt>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {cs.map((c, i) => (
              <Txt key={i} size={13} color={c.text ? c.color : undefined} opacity={c.text ? 1 : O.ghost} style={[mono, { flex: COLS[i] }]} numberOfLines={1}>
                {c.text ?? '—'}
              </Txt>
            ))}
          </View>
        </View>
        {/* Your own days can't be liked: the heart only shows the count and opens the likers. */}
        <Pressable
          onPress={() => (mine ? it.likes > 0 && onLikers(it) : onLike(it))}
          onLongPress={() => onLikers(it)}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={mine ? `${t.logs.likedBy}: ${t.logs.likes(it.likes)}` : it.liked ? t.logs.unlike : t.logs.like}
          accessibilityHint={mine ? undefined : t.logs.holdForLikers}
          accessibilityState={mine ? { disabled: it.likes === 0 } : { selected: it.liked }}
          accessibilityActions={mine ? undefined : [{ name: 'longpress', label: t.logs.likedBy }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onLikers(it)}
          hitSlop={6}
          style={{ minWidth: 52, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}
        >
          <IconHeart size={18} filled={mine ? it.likes > 0 : it.liked} color={(mine ? it.likes > 0 : it.liked) ? th.red : th.a(O.faint)} />
          <Txt size={12} opacity={(mine ? it.likes > 0 : it.liked) ? 1 : O.faint} style={[mono, { minWidth: 14 }]}>
            {it.likes > 0 ? it.likes : ''}
          </Txt>
        </Pressable>
      </View>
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

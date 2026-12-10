import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, View } from 'react-native';
import { useAccount } from '../data/account';
import { useFriends } from '../data/friends';
import { fetchFeed, setLike, type FeedItem } from '../data/social';
import type { Goals } from '../data/types';
import { useStore } from '../data/store';
import { Button } from '../ui/Button';
import { IconHeart } from '../ui/Icons';
import { Txt } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { useNav } from '../ui/nav';
import { shortDate, toKey, todayKey } from '../lib/date';
import { DECIMAL_SEP, fmtInt, fmtWeight } from '../lib/format';
import { t } from '../i18n';

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' });

const stamp = (iso: string) => {
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const k = toKey(d);
  return k === todayKey() ? hm : `${shortDate(k)} ${hm}`;
};

/** The day's values as log tokens; kcal and steps coloured by the goals. */
function tokens(it: FeedItem, th: ReturnType<typeof useTheme>, g: Goals) {
  const out: { text: string; color?: string }[] = [];
  if (it.weightKg != null) out.push({ text: `${fmtWeight(it.weightKg).replace('.', DECIMAL_SEP)}kg` });
  if (it.kcal != null) out.push({ text: `${fmtInt(it.kcal)}kcal`, color: it.kcal > g.kcalMax ? th.red : th.green });
  if (it.steps != null) out.push({ text: `${fmtInt(it.steps)} ${t.units.steps}`, color: it.steps < g.stepsMin ? th.red : th.green });
  if (it.sport === 'weights' || it.sport === 'other') {
    const name = it.sport === 'weights' ? t.today.sportWeights : it.sportName || t.today.sportOther;
    out.push({ text: `${name.toLowerCase()}${it.sportMinutes ? `·${it.sportMinutes}${t.units.min}` : ''}` });
  }
  return out;
}

export function LogsScreen({ active }: { active: boolean }) {
  const th = useTheme();
  const account = useAccount();
  const friends = useFriends();
  const { go } = useNav();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(true);
  const loadingMore = useRef(false);

  const load = useCallback(async () => {
    try {
      const page = await fetchFeed();
      setItems(page);
      setMore(page.length >= 40);
      setError(null);
    } catch (e) {
      console.error('fetchFeed failed', e);
      setError(`${t.logs.failed} ${(e as Error).message}`);
    }
  }, []);

  // Refresh whenever the tab comes into view.
  useEffect(() => {
    if (active && account) load();
  }, [active, account, load]);

  const loadMore = async () => {
    if (!items?.length || !more || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const page = await fetchFeed(items[items.length - 1].updatedAt);
      setItems((cur) => [...(cur ?? []), ...page]);
      setMore(page.length >= 40);
    } catch (e) {
      console.error('fetchFeed (more) failed', e);
    } finally {
      loadingMore.current = false;
    }
  };

  const toggleLike = useCallback(
    async (it: FeedItem) => {
      if (!account) return;
      const on = !it.liked;
      const patch = (liked: boolean, delta: number) =>
        setItems((cur) => cur?.map((x) => (x.userId === it.userId && x.date === it.date ? { ...x, liked, likes: x.likes + delta } : x)) ?? cur);
      patch(on, on ? 1 : -1);
      try {
        await setLike(it.userId, it.date, on, account.userId);
      } catch (e) {
        console.error('setLike failed', e);
        patch(!on, on ? -1 : 1);
      }
    },
    [account],
  );

  if (!account) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
        <Txt size={14} opacity={O.muted}>
          {t.logs.signedOut}
        </Txt>
      </View>
    );
  }

  const header = (
    <View style={{ paddingTop: 16, paddingBottom: 12, gap: 4 }}>
      <Txt size={28} weight="semibold" accessibilityRole="header">
        {t.tabs.logs}
      </Txt>
      <Txt size={12} opacity={O.faint} style={{ fontFamily: MONO }} accessibilityElementsHidden importantForAccessibility="no">
        {t.logs.prompt}
      </Txt>
    </View>
  );

  const empty = !items ? (
    error ? (
      <View style={{ gap: 12, paddingTop: 12 }}>
        <Txt size={13} color={th.red} selectable>
          {error}
        </Txt>
        <Button label={t.logs.retry} onPress={load} />
      </View>
    ) : (
      <ActivityIndicator color={th.a(O.muted)} style={{ marginTop: 24 }} />
    )
  ) : (
    <View style={{ gap: 14, paddingTop: 12 }}>
      <Txt size={13} opacity={O.muted} style={{ fontFamily: MONO, lineHeight: 20 }}>
        {t.logs.empty}
      </Txt>
      {!friends?.friends.length && <Button label={t.logs.addFriends} onPress={() => go('profile')} />}
    </View>
  );

  return (
    <FlatList
      data={items ?? []}
      keyExtractor={(it) => `${it.userId}:${it.date}`}
      renderItem={({ item }) => <LogLine it={item} mine={item.userId === account.userId} onLike={toggleLike} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={
        items?.length && !more ? (
          <Txt size={11} opacity={O.faint} align="center" style={{ fontFamily: MONO, paddingVertical: 20 }}>
            {t.logs.end}
          </Txt>
        ) : undefined
      }
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={th.a(O.muted)}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([load(), friends?.reload()]);
            setRefreshing(false);
          }}
        />
      }
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
    />
  );
}

const LogLine = memo(function LogLine({ it, mine, onLike }: { it: FeedItem; mine: boolean; onLike: (it: FeedItem) => void }) {
  const th = useTheme();
  const { settings } = useStore();
  const toks = tokens(it, th, settings.goals);
  const who = `@${it.username ?? '?'}`;
  const summary = toks.map((x) => x.text).join(', ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: th.a(O.ghost), gap: 8 }}>
      <View style={{ flex: 1, gap: 3 }} accessible accessibilityLabel={`${who}${mine ? ` (${t.logs.you})` : ''}, ${shortDate(it.date)}: ${summary}. ${t.logs.likes(it.likes)}`}>
        <Txt size={12} style={{ fontFamily: MONO }} numberOfLines={1}>
          <Txt size={12} opacity={O.faint} style={{ fontFamily: MONO }}>
            [{stamp(it.updatedAt)}]{' '}
          </Txt>
          <Txt size={12} weight="semibold" style={{ fontFamily: MONO, fontWeight: '700' }}>
            {who}
          </Txt>
          {mine && (
            <Txt size={12} opacity={O.faint} style={{ fontFamily: MONO }}>
              {' '}({t.logs.you})
            </Txt>
          )}
          <Txt size={12} opacity={O.faint} style={{ fontFamily: MONO }}>
            {'  '}
            {shortDate(it.date)}
          </Txt>
        </Txt>
        <Txt size={13} style={{ fontFamily: MONO, lineHeight: 19 }}>
          <Txt size={13} opacity={O.faint} style={{ fontFamily: MONO }}>
            {'> '}
          </Txt>
          {toks.map((x, i) => (
            <Txt key={i} size={13} color={x.color} style={{ fontFamily: MONO }}>
              {i ? '  ' : ''}
              {x.text}
            </Txt>
          ))}
        </Txt>
      </View>
      <Pressable
        onPress={() => onLike(it)}
        accessibilityRole="button"
        accessibilityLabel={it.liked ? t.logs.unlike : t.logs.like}
        accessibilityState={{ selected: it.liked }}
        hitSlop={6}
        style={{ minWidth: 44, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}
      >
        <IconHeart size={18} filled={it.liked} color={it.liked ? th.red : th.a(O.faint)} />
        {it.likes > 0 && (
          <Txt size={12} opacity={it.liked ? 1 : O.faint} style={{ fontFamily: MONO }}>
            {it.likes}
          </Txt>
        )}
      </Pressable>
    </View>
  );
});

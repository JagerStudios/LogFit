import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useAccount } from '../data/account';
import { useFriends } from '../data/friends';
import { fetchFeed, setLike, type FeedItem } from '../data/social';
import { Button } from '../ui/Button';
import { LikersSheet, LogCard, MONO, useLikeToggle } from '../ui/LogCard';
import { Txt } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { useNav } from '../ui/nav';
import { t } from '../i18n';

export { MONO };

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

  const toggleLike = useLikeToggle(setItems, account?.userId, setLike);
  const [likers, setLikers] = useState<FeedItem | null>(null);
  const openLikers = useCallback((it: FeedItem) => setLikers(it), []);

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
    <>
    <FlatList
      data={items ?? []}
      keyExtractor={(it) => `${it.userId}:${it.date}`}
      renderItem={({ item }) => <LogCard it={item} mine={item.userId === account.userId} onLike={toggleLike} onLikers={openLikers} />}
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
    <LikersSheet day={likers && { userId: likers.userId, date: likers.date }} onClose={() => setLikers(null)} />
    </>
  );
}

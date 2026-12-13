import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconLock, IconLogs, IconProfile, IconShoe, IconStats, IconToday } from './Icons';
import { Txt } from './Txt';
import { useTheme, O } from './theme';
import { TABS, type TabKey } from './nav';
import { t } from '../i18n';

const ICONS = { logs: IconLogs, walk: IconShoe, today: IconToday, profile: IconProfile, stats: IconStats } as const;

/** `badge` puts a small yellow dot on a tab (pending friend requests, a tab that just opened); `locked` a small lock. */
export function TabBar({
  active,
  onPress,
  badge,
  locked,
}: {
  active: TabKey;
  onPress: (k: TabKey) => void;
  badge?: Partial<Record<TabKey, boolean>>;
  locked?: Partial<Record<TabKey, boolean>>;
}) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: th.a(O.line), backgroundColor: th.bg, paddingBottom: Math.max(insets.bottom, 8) }}
    >
      {TABS.map((k) => {
        const on = k === active;
        const Icon = ICONS[k];
        return (
          <Pressable
            key={k}
            onPress={() => onPress(k)}
            accessibilityRole="tab"
            accessibilityLabel={locked?.[k] ? `${t.tabs[k]}, ${t.lock.locked}` : badge?.[k] ? `${t.tabs[k]} •` : t.tabs[k]}
            accessibilityState={{ selected: on }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 8, minHeight: 52, gap: 3 }}
          >
            <View>
              <Icon size={22} color={on ? th.fg : th.a(O.faint)} stroke={on ? 1.8 : 1.3} />
              {locked?.[k] && (
                <View style={{ position: 'absolute', top: -3, right: -7, backgroundColor: th.bg, borderRadius: 6, padding: 1 }}>
                  <IconLock color={th.a(O.faint)} />
                </View>
              )}
              {badge?.[k] && !locked?.[k] && <View style={{ position: 'absolute', top: -1, right: -3, width: 7, height: 7, borderRadius: 4, backgroundColor: th.yellow }} />}
            </View>
            <Txt size={11} weight={on ? 'medium' : 'regular'} opacity={on ? 1 : O.faint}>
              {t.tabs[k]}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

import React from 'react';
import { View } from 'react-native';
import type { Unlockable } from '../data/types';
import { useStore } from '../data/store';
import { UNLOCK_AT, loggedDays } from '../lib/unlocks';
import { useNav } from '../ui/nav';
import { Button } from '../ui/Button';
import { Txt } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { t } from '../i18n';

/** Stands in for a tab until enough days are logged: one dot per day needed, filled as they come. */
export function LockedScreen({ feature }: { feature: Unlockable }) {
  const th = useTheme();
  const { data, requestFocus } = useStore();
  const { go } = useNav();
  const need = UNLOCK_AT[feature];
  const n = Math.min(loggedDays(data.entries), need);
  return (
    <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: 'center', gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Txt size={22}>{t.tabs[feature]}</Txt>
        <Txt size={14} opacity={O.muted}>
          {t.lock.opensAt(need)}
        </Txt>
      </View>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityLabel={t.lock.progress(n, need)}>
          {Array.from({ length: need }, (_, i) => (
            <View
              key={i}
              style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i < n ? th.fg : 'transparent', borderWidth: 1, borderColor: i < n ? th.fg : th.a(O.faint) }}
            />
          ))}
        </View>
        <Txt size={12} num opacity={O.faint}>
          {t.lock.progress(n, need)}
        </Txt>
      </View>
      <Txt size={14} opacity={O.muted}>
        {t.lock.why}
      </Txt>
      <Button
        label={t.lock.cta}
        onPress={() => {
          go('today');
          requestFocus();
        }}
      />
    </View>
  );
}

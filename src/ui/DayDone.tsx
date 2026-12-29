import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { isComplete } from '../data/types';
import { useStore } from '../data/store';
import { dayInsight } from '../lib/insight';
import type { DayKey } from '../lib/date';
import { t } from '../i18n';
import { IconCheck } from './Icons';
import { Txt } from './Txt';
import { useTheme, O } from './theme';
import { dur, DUR } from './motion';

/** Shown under the form once the day is complete. It animates only at the moment that happens. */
export function DayDone({ date }: { date: DayKey }) {
  const th = useTheme();
  const { data, settings } = useStore();
  const done = isComplete(data.entries[date]);
  const wasDone = useRef(done);
  const card = useRef(new Animated.Value(1)).current;
  const tick = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const justDone = done && !wasDone.current;
    wasDone.current = done;
    if (!justDone || !dur(1)) return;
    card.setValue(0);
    tick.setValue(0);
    Animated.sequence([
      Animated.timing(card, { toValue: 1, duration: DUR.slow, useNativeDriver: true }),
      Animated.spring(tick, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 8 }),
    ]).start();
  }, [done, card, tick]);

  if (!done) return null;
  return (
    <Animated.View
      accessible
      accessibilityLiveRegion="polite"
      style={{
        opacity: card,
        transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: th.a(O.line),
        borderRadius: 14,
        padding: 16,
        marginTop: 20,
      }}
    >
      <Animated.View style={{ transform: [{ scale: tick }], width: 32, height: 32, borderRadius: 16, backgroundColor: th.green, alignItems: 'center', justifyContent: 'center' }}>
        <IconCheck size={18} color={th.bg} />
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Txt size={15} weight="medium">
          {t.done.title}
        </Txt>
        <Txt size={14} opacity={O.muted} num>
          {dayInsight(data.entries, date, settings.goals)}
        </Txt>
      </View>
    </Animated.View>
  );
}

import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { IconCheck } from './Icons';
import { useTheme, O } from './theme';
import { dur } from './motion';
import { t } from '../i18n';

/** Small, quiet confirmation that appears briefly after each auto-save. */
export function SavedTick({ nonce }: { nonce: number }) {
  const th = useTheme();
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!nonce) return;
    o.stopAnimation();
    o.setValue(0);
    Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: dur(120), useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(o, { toValue: 0, duration: dur(400), useNativeDriver: true }),
    ]).start();
  }, [nonce, o]);
  return (
    <Animated.View style={{ opacity: o }} accessibilityLabel={nonce ? t.today.saved : undefined} accessibilityLiveRegion="polite">
      <IconCheck size={14} color={th.a(O.muted)} />
    </Animated.View>
  );
}

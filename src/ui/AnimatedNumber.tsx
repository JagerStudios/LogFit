import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { Txt, type TxtProps } from './Txt';
import { dur, DUR } from './motion';

/** Text that slides up slightly when its content changes (transform + opacity only). */
export function AnimatedNumber({ children, ...p }: TxtProps & { children: string }) {
  const y = useRef(new Animated.Value(0)).current;
  const o = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const d = dur(DUR.base);
    if (!d) return;
    y.setValue(6);
    o.setValue(0.25);
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: d, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: d, useNativeDriver: true }),
    ]).start();
  }, [children, y, o]);
  return (
    <Animated.View style={{ transform: [{ translateY: y }], opacity: o }}>
      <Txt num {...p}>
        {children}
      </Txt>
    </Animated.View>
  );
}

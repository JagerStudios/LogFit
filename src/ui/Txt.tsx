import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from './theme';

export const FONTS = {
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

type Weight = keyof typeof FONTS;

export interface TxtProps extends TextProps {
  size?: number;
  weight?: Weight;
  opacity?: number;
  color?: string;
  /** Tabular figures: digits keep the same width so changing numbers don't jitter. */
  num?: boolean;
  align?: TextStyle['textAlign'];
}

export function Txt({ size = 15, weight = 'regular', opacity = 1, color, num, align, style, ...rest }: TxtProps) {
  const th = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={size >= 28 ? 1.25 : 1.6}
      {...rest}
      style={[
        {
          fontFamily: FONTS[weight],
          fontSize: size,
          lineHeight: Math.round(size * (size >= 28 ? 1.12 : 1.35)),
          color: color ?? (opacity === 1 ? th.fg : th.a(opacity)),
          textAlign: align,
          letterSpacing: size >= 28 ? -size * 0.02 : 0,
        },
        num && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}

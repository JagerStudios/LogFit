import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOGO_INNER, LOGO_VIEWBOX } from './logo.generated';
import { useTheme } from '../ui/theme';
import { Txt } from '../ui/Txt';

/**
 * The one logo component used across the app.
 * To change the logo: replace assets/logo/logo.svg and run `npm run logo`.
 */
export function Logo({ size = 22, withName = true, color }: { size?: number; withName?: boolean; color?: string }) {
  const th = useTheme();
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEWBOX}">${LOGO_INNER.replace(/__FILL__/g, color ?? th.fg)}</svg>`;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="LogFit" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <SvgXml xml={xml} width={size} height={size} />
      {withName && (
        <Txt size={size * 0.8} weight="semibold" color={color} style={{ letterSpacing: size >= 32 ? -0.3 : 0 }}>
          LogFit
        </Txt>
      )}
    </View>
  );
}

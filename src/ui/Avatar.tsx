import React from 'react';
import { Image, View } from 'react-native';
import { avatarUrl } from '../data/profile';
import { Txt } from './Txt';
import { useTheme, O } from './theme';

/** Round profile photo; falls back to the first letter of the username. */
export function Avatar({ path, name, size = 40 }: { path: string | null | undefined; name?: string | null; size?: number }) {
  const th = useTheme();
  const url = avatarUrl(path);
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 1, borderColor: th.a(O.line), backgroundColor: th.a(O.ghost), alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      ) : (
        <Txt size={size * 0.4} weight="medium" opacity={O.faint}>
          {(name ?? '?').slice(0, 1).toUpperCase()}
        </Txt>
      )}
    </View>
  );
}

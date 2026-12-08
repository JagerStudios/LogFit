import React from 'react';
import { Pressable } from 'react-native';
import { Txt } from './Txt';
import { useTheme, O } from './theme';

export function SmallButton({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        minHeight: 44,
        paddingHorizontal: 16,
        borderRadius: 12,
        justifyContent: 'center',
        backgroundColor: primary ? th.fg : 'transparent',
        borderWidth: primary ? 0 : 1,
        borderColor: th.a(O.line),
      }}
    >
      <Txt size={14} weight="medium" color={primary ? th.bg : th.fg}>
        {label}
      </Txt>
    </Pressable>
  );
}

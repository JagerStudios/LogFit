import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Txt } from './Txt';
import { useTheme, O } from './theme';

/** Full-width button. Primary = solid fg, secondary = outlined. */
export function Button({
  label,
  onPress,
  primary,
  busy,
  disabled,
  icon,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
}) {
  const th = useTheme();
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={{
        minHeight: 52,
        borderRadius: 14,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? th.fg : 'transparent',
        borderWidth: primary ? 0 : 1,
        borderColor: th.a(O.line),
        opacity: disabled ? O.faint : 1,
      }}
    >
      {busy ? (
        <ActivityIndicator color={primary ? th.bg : th.fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {icon}
          <Txt size={16} weight="semibold" color={primary ? th.bg : th.fg}>
            {label}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

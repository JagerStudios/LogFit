import React from 'react';
import { Pressable, View } from 'react-native';
import { Txt } from './Txt';
import { useTheme, O } from './theme';

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  label?: string;
}) {
  const th = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', borderWidth: 1, borderColor: th.a(O.line), borderRadius: 12, padding: 3 }}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel, checked: sel }}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: sel ? th.fg : 'transparent' }}
          >
            <Txt size={14} weight={sel ? 'semibold' : 'regular'} color={sel ? th.bg : th.a(O.muted)}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

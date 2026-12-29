import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import { Txt, FONTS } from './Txt';
import { IconClose } from './Icons';
import { useTheme, O } from './theme';
import { fmtInt, fmtWeight, parseDecimalInput, parseIntInput, sanitizeDecimal, DECIMAL_SEP } from '../lib/format';
import { t } from '../i18n';

export interface NumberFieldProps {
  label: string;
  unit: string;
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  kind?: 'int' | 'decimal';
  /** Accent colour for the current value, e.g. green/red against a goal. */
  tone?: (v: number) => string | undefined;
  /** Range outside which a non-blocking warning is shown. */
  plausible?: { min: number; max: number };
  size?: number;
  /** Extra line under the field (e.g. goal hint). */
  hint?: string;
  /** Value was filled in automatically: shown grey until the user edits it. */
  muted?: boolean;
  /** One-tap values, offered while the field is empty. */
  suggestions?: { value: number; label: string }[];
}

const display = (v: number | undefined, kind: 'int' | 'decimal') => {
  if (v == null) return '';
  if (kind === 'int') return fmtInt(v);
  return fmtWeight(v).replace('.', DECIMAL_SEP);
};

export const NumberField = forwardRef<TextInputInstance, NumberFieldProps>(function NumberField(
  { label, unit, value, onCommit, kind = 'int', tone, plausible, size = 40, hint, muted, suggestions },
  ref,
) {
  const th = useTheme();
  const [text, setText] = useState(display(value, kind));
  const focused = useRef(false);
  const [editing, setEditing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inner = useRef<TextInputInstance>(null);

  // Follow external changes (import, editing another day) while not typing.
  useEffect(() => {
    if (!focused.current) setText(display(value, kind));
  }, [value, kind]);

  const parse = (s: string) => (kind === 'int' ? parseIntInput(s) : parseDecimalInput(s));
  const current = parse(text);

  const commit = (s: string) => {
    if (timer.current) clearTimeout(timer.current);
    const n = parse(s);
    if (n !== value) onCommit(n);
  };

  const onChange = (raw: string) => {
    const s = kind === 'int' ? (parseIntInput(raw) != null ? fmtInt(parseIntInput(raw)!) : '') : sanitizeDecimal(raw);
    setText(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(s), 450);
  };

  const pick = (v: number) => {
    // Set the text too: a focused field ignores outside changes and would save its old text on blur.
    const s = display(v, kind);
    setText(s);
    commit(s);
    setTimeout(() => inner.current?.blur(), 0);
  };

  const color = current != null && tone ? tone(current) : undefined;
  // Inputs don't size to content on every platform; measure the text instead.
  const [w, setW] = useState(0);
  const warn = current != null && plausible && (current < plausible.min || current > plausible.max);

  return (
    <Pressable
      onPress={() => inner.current?.focus()}
      accessible={false}
      style={{ paddingVertical: 10, minHeight: 44 }}
    >
      <Txt size={13} weight="medium" opacity={O.muted}>
        {label}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Txt
          size={size}
          weight="light"
          num
          aria-hidden
          importantForAccessibility="no"
          onLayout={(ev) => setW(Math.ceil(ev.nativeEvent.layout.width))}
          style={{ position: 'absolute', opacity: 0 }}
        >
          {text || '-'}
        </Txt>
        <TextInput
          ref={(r) => {
            inner.current = r;
            if (typeof ref === 'function') ref(r);
            else if (ref) ref.current = r;
          }}
          value={text}
          onChangeText={onChange}
          onFocus={() => {
            focused.current = true;
            setEditing(true);
          }}
          onBlur={() => {
            focused.current = false;
            setEditing(false);
            commit(text);
            setText(display(parse(text), kind));
          }}
          keyboardType={kind === 'int' ? 'number-pad' : 'decimal-pad'}
          inputMode={kind === 'int' ? 'numeric' : 'decimal'}
          placeholder="-"
          placeholderTextColor={th.a(O.line + 0.06)}
          accessibilityLabel={`${label}, ${unit}`}
          accessibilityHint={warn ? t.today.unusual : undefined}
          maxFontSizeMultiplier={1.25}
          selectionColor={th.fg}
          style={{
            fontFamily: FONTS.light,
            fontSize: size,
            color: muted && !editing ? th.a(O.muted) : th.fg,
            fontVariant: ['tabular-nums'],
            letterSpacing: -size * 0.02,
            padding: 0,
            width: w ? w + 6 : undefined,
            minWidth: size * 0.8,
            maxWidth: '75%',
          }}
        />
        <Txt size={15} opacity={text ? O.muted : O.faint}>
          {unit}
        </Txt>
        {text ? (
          <Pressable
            onPress={() => {
              setText('');
              commit('');
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t.today.clear} ${label}`}
            style={{ marginLeft: 'auto', width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center', alignSelf: 'center' }}
          >
            <IconClose size={16} color={th.a(O.faint)} />
          </Pressable>
        ) : null}
      </View>
      {warn ? (
        <Txt size={12} color={th.yellow} style={{ marginTop: 2 }}>
          {t.today.unusual}
        </Txt>
      ) : hint ? (
        // The goal colour lives on this small line, so the big number stays quiet.
        <Txt size={12} color={color} opacity={color ? 1 : O.faint} style={{ marginTop: 2 }}>
          {hint}
        </Txt>
      ) : null}
      {!text && !!suggestions?.length && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {suggestions.map((s) => (
            <Pressable
              key={s.value}
              onPress={() => pick(s.value)}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${s.label} ${unit}`}
              hitSlop={4}
              style={{ minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: th.a(O.line) }}
            >
              <Txt size={13} opacity={O.muted} num>
                {s.label}
              </Txt>
            </Pressable>
          ))}
        </View>
      )}
    </Pressable>
  );
});

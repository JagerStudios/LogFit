import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PLAUSIBLE } from '../config';
import { useStore } from '../data/store';
import { dayLabel, todayKey } from '../lib/date';
import { DECIMAL_SEP, fmtWeight, parseDecimalInput, sanitizeDecimal } from '../lib/format';
import { t } from '../i18n';
import { Button } from './Button';
import { IconClose } from './Icons';
import { Txt, FONTS } from './Txt';
import { useTheme, O } from './theme';

const show = (kg: number) => fmtWeight(kg).replace('.', DECIMAL_SEP);

/**
 * The weekly weigh-in: one number for today. Opened by Monday's notification. It sits in the
 * upper part of the screen so the keyboard never covers it.
 */
export function WeighIn({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {visible && <Card onClose={onClose} />}
    </Modal>
  );
}

function Card({ onClose }: { onClose: () => void }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { data, weights, updateEntry } = useStore();
  const today = todayKey();
  const saved = data.entries[today]?.weightKg;
  const [text, setText] = useState(saved != null ? show(saved) : '');
  const input = useRef<TextInputInstance>(null);
  const kg = parseDecimalInput(text);
  const ok = kg != null && kg >= PLAUSIBLE.weightKg.min && kg <= PLAUSIBLE.weightKg.max;
  const last = [...weights].reverse().find((w) => w.date < today);

  // Android opens the keyboard only once the modal's window has focus.
  useEffect(() => {
    const id = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(id);
  }, []);

  // Like every other field, a typed number is kept however the card is closed.
  const close = () => {
    if (ok && kg !== saved) updateEntry(today, { weightKg: kg });
    onClose();
  };

  return (
    <View style={{ flex: 1 }}>
      <Pressable
        onPress={close}
        accessibilityLabel={t.settings.close}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }}
      />
      <ScrollView
        pointerEvents="box-none"
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingTop: insets.top + 72, paddingHorizontal: 24, alignItems: 'center' }}
      >
        <View
          accessibilityViewIsModal
          style={{ width: '100%', maxWidth: 400, backgroundColor: th.bg, borderRadius: 20, borderWidth: 1, borderColor: th.a(O.line), padding: 24, gap: 16 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt size={17} weight="medium" accessibilityRole="header" style={{ flex: 1 }}>
              {t.weighIn.title}
            </Txt>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t.settings.close}
              style={{ width: 44, height: 44, marginVertical: -12, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}
            >
              <IconClose size={18} color={th.a(O.muted)} />
            </Pressable>
          </View>

          <Pressable accessible={false} onPress={() => input.current?.focus()} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 }}>
            <TextInput
              ref={input}
              value={text}
              onChangeText={(s) => setText(sanitizeDecimal(s).slice(0, 6))}
              onSubmitEditing={close}
              keyboardType="decimal-pad"
              inputMode="decimal"
              returnKeyType="done"
              placeholder={last ? show(last.kg) : show(70)}
              placeholderTextColor={th.a(O.line + 0.06)}
              accessibilityLabel={`${t.today.weightLabel}, ${t.units.kg}`}
              maxFontSizeMultiplier={1.2}
              selectionColor={th.yellow}
              style={{ fontFamily: FONTS.light, fontSize: 64, color: th.fg, padding: 0, width: 190, textAlign: 'right', fontVariant: ['tabular-nums'], letterSpacing: -1.5 }}
            />
            <Txt size={22} opacity={O.muted}>
              {t.units.kg}
            </Txt>
          </Pressable>

          <Txt size={13} align="center" color={kg != null && !ok ? th.yellow : th.a(O.muted)} num accessibilityLiveRegion="polite">
            {kg != null && !ok ? t.today.unusual : last ? t.weighIn.last(show(last.kg), dayLabel(last.date)) : t.weighIn.first}
          </Txt>

          <Button primary label={t.weighIn.save} onPress={close} disabled={!ok} />
        </View>
      </ScrollView>
    </View>
  );
}

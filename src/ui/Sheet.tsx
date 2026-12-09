import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconClose } from './Icons';
import { Txt } from './Txt';
import { useTheme, O } from './theme';
import { t } from '../i18n';

/** Bottom sheet over a dimmed backdrop, same look as Settings. */
export function Sheet({
  visible,
  onClose,
  title,
  right,
  children,
  tall,
  scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  tall?: boolean;
  scroll?: boolean;
}) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 + insets.bottom, gap: 18 }}>
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingHorizontal: 24, paddingBottom: insets.bottom }}>{children}</View>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' }} onPress={onClose} accessibilityLabel={t.settings.close} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: th.bg,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            borderTopWidth: 1,
            borderColor: th.a(O.line),
            ...(tall ? { height: '88%' } : { maxHeight: '88%' }),
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 4, minHeight: 56, gap: 8 }}>
            <Txt size={17} weight="semibold" accessibilityRole="header" style={{ flex: 1 }} numberOfLines={1}>
              {title ?? ''}
            </Txt>
            {right}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.settings.close} style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
              <IconClose size={18} color={th.a(O.muted)} />
            </Pressable>
          </View>
          {body}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

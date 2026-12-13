import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Logo } from '../brand/Logo';
import { useStore } from '../data/store';
import { EntryForm, type EntryFormHandle } from '../ui/EntryForm';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { IconChevron, IconMoon, IconSliders, IconSun } from '../ui/Icons';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { useNav } from '../ui/nav';
import { dotSpec } from '../ui/dots';
import { addDays, fromKey, longDate, toKey, todayKey } from '../lib/date';
import { DECIMAL_SEP, fmtDelta, fmtWeight, parseDecimalInput, sanitizeDecimal } from '../lib/format';
import { PLAUSIBLE } from '../config';
import { stepStreak } from '../lib/streak';
import { requestReminderPermission } from '../lib/notify';
import { SmallButton } from '../ui/SmallButton';
import { t } from '../i18n';

export function TodayScreen({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const th = useTheme();
  const { focusNonce, focusDay, settings, updateSettings } = useStore();
  const { openSettings } = useNav();
  const form = useRef<EntryFormHandle>(null);
  const today = todayKey();
  // The day being edited; defaults to today, can step back to past days.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && picked < today ? picked : today;
  const isToday = date === today;
  const step = (n: number) => {
    const k = toKey(addDays(fromKey(date), n));
    setPicked(k >= today ? null : k);
  };

  useEffect(() => {
    if (!focusNonce) return;
    setPicked(focusDay && focusDay < todayKey() ? focusDay : null);
    setTimeout(() => form.current?.focusFirstEmpty(), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56 }}>
        <Logo size={22} />
        <View style={{ flexDirection: 'row' }}>
          <IconButton label={t.settings.toggleTheme} onPress={onToggleTheme}>
            {dark ? <IconSun /> : <IconMoon />}
          </IconButton>
          <IconButton label={t.settings.open} onPress={openSettings}>
            <IconSliders />
          </IconButton>
        </View>
      </View>

      {!settings.notifAsked && Platform.OS !== 'web' && (
        <View style={{ borderWidth: 1, borderColor: th.a(O.line), borderRadius: 14, padding: 16, marginTop: 8, gap: 10 }}>
          <Txt size={14} weight="medium">
            {t.notif.askTitle}
          </Txt>
          <Txt size={14} opacity={O.muted}>
            {t.notif.askBody}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <SmallButton
              primary
              label={t.notif.allow}
              onPress={async () => {
                await requestReminderPermission();
                updateSettings({ notifAsked: true });
              }}
            />
            <SmallButton label={t.notif.notNow} onPress={() => updateSettings({ notifAsked: true, reminder: { ...settings.reminder, enabled: false } })} />
          </View>
        </View>
      )}

      <WeightHeader date={today} />

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20, marginLeft: -12 }}>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={t.today.prevDay} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <IconChevron dir="left" size={18} color={th.a(O.muted)} />
        </Pressable>
        <Txt size={13} weight={isToday ? 'regular' : 'medium'} opacity={isToday ? O.faint : 1} accessibilityLiveRegion="polite">
          {longDate(date)}
        </Txt>
        <Pressable
          disabled={isToday}
          onPress={() => step(1)}
          accessibilityRole="button"
          accessibilityLabel={t.today.nextDay}
          accessibilityState={{ disabled: isToday }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: isToday ? O.ghost : 1 }}
        >
          <IconChevron dir="right" size={18} color={th.a(O.muted)} />
        </Pressable>
        {!isToday && (
          <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={{ marginLeft: 'auto', minHeight: 44, justifyContent: 'center' }}>
            <Txt size={13} weight="medium">
              {t.today.backToToday}
            </Txt>
          </Pressable>
        )}
      </View>
      <View style={{ height: 1, backgroundColor: th.a(O.line), marginBottom: 6 }} />
      {/* Past days also get a weight field; today's weight lives in the header. */}
      <EntryForm ref={form} key={date} date={date} showWeight={!isToday} />

      <WeekStrip selected={date} onPick={(k) => setPicked(k === today ? null : k)} />
    </ScrollView>
  );
}

function WeightHeader({ date }: { date: string }) {
  const th = useTheme();
  const { weights, data, updateEntry } = useStore();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const latest = weights[weights.length - 1];
  const prev = weights[weights.length - 2];
  const delta = latest && prev ? latest.kg - prev.kg : undefined;
  const todayKg = data.entries[date]?.weightKg;
  const parsed = parseDecimalInput(text);
  const warn = parsed != null && (parsed < PLAUSIBLE.weightKg.min || parsed > PLAUSIBLE.weightKg.max);

  const finish = () => {
    setEditing(false);
    const v = parseDecimalInput(text);
    if (v !== todayKg) updateEntry(date, { weightKg: v });
  };

  return (
    <View style={{ marginTop: 20 }}>
      {editing ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <TextInput
            autoFocus
            value={text}
            onChangeText={(s) => setText(sanitizeDecimal(s))}
            onBlur={finish}
            onSubmitEditing={finish}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder={latest ? fmtWeight(latest.kg).replace('.', DECIMAL_SEP) : '-'}
            placeholderTextColor={th.a(O.ghost + 0.1)}
            accessibilityLabel={`${t.today.weightLabel}, ${t.units.kg}`}
            maxFontSizeMultiplier={1.2}
            selectionColor={th.fg}
            style={{ fontFamily: FONTS.light, fontSize: 64, color: th.fg, padding: 0, fontVariant: ['tabular-nums'], letterSpacing: -1.5, minWidth: 120 }}
          />
          <Txt size={22} opacity={O.muted}>
            {t.units.kg}
          </Txt>
        </View>
      ) : (
        <Pressable
          onPress={() => {
            setText(todayKg != null ? fmtWeight(todayKg).replace('.', DECIMAL_SEP) : '');
            setEditing(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={latest ? `${t.today.weightLabel} ${fmtWeight(latest.kg)} ${t.units.kg}` : t.today.weightEmpty}
          accessibilityHint={t.today.weightEmpty}
          style={{ minHeight: 76 }}
        >
          {latest ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <AnimatedNumber size={64} weight="light">
                {fmtWeight(latest.kg)}
              </AnimatedNumber>
              <Txt size={22} opacity={O.muted}>
                {t.units.kg}
              </Txt>
            </View>
          ) : (
            <Txt size={64} weight="light" opacity={O.line + 0.06} num>
              -
            </Txt>
          )}
        </Pressable>
      )}
      {warn ? (
        <Txt size={13} color={th.yellow}>
          {t.today.unusual}
        </Txt>
      ) : (
        <Txt size={14} opacity={O.muted} num>
          {delta != null ? `${fmtDelta(delta)} ${t.today.sinceLast}` : !latest ? t.today.weightEmpty : ' '}
          {latest && todayKg == null && !editing ? `  ·  ${t.today.weightEmpty.toLowerCase()}` : ''}
        </Txt>
      )}
    </View>
  );
}

function WeekStrip({ selected, onPick }: { selected: string; onPick: (k: string) => void }) {
  const th = useTheme();
  const { data, settings } = useStore();
  const { go } = useNav();
  const today = fromKey(todayKey());
  const streak = stepStreak(data.entries, settings.goals.stepsMin, todayKey());
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const W = 40;
  return (
    <View style={{ marginTop: 36 }}>
      <Pressable
        onPress={() => go('profile')}
        accessibilityRole="link"
        accessibilityLabel={`${t.today.last7}, ${t.tabs.profile}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, alignSelf: 'flex-start' }}
      >
        <Txt size={13} weight="medium" opacity={O.muted}>
          {t.today.last7}
        </Txt>
        <IconChevron dir="right" size={14} color={th.a(O.muted)} />
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {days.map((d, i) => {
          const k = toKey(d);
          const spec = dotSpec(th, data.entries[k], false)!;
          const isToday = i === 6;
          const sel = k === selected;
          return (
            <Pressable
              key={k}
              onPress={() => onPick(k)}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={longDate(k)}
              style={{ alignItems: 'center', width: W, minHeight: 44, gap: 4 }}
            >
              <Svg width={20} height={20}>
                {isToday && <Circle cx={10} cy={10} r={8.5} stroke={th.yellow} strokeWidth={1.2} fill="none" />}
                {spec.ring && <Circle cx={10} cy={10} r={spec.r + 2} stroke={spec.ring} strokeWidth={1} fill="none" />}
                <Circle cx={10} cy={10} r={spec.r} fill={spec.fill} />
              </Svg>
              <Txt size={11} opacity={sel ? 1 : O.faint} weight={sel ? 'medium' : 'regular'}>
                {t.weekdaysShort[(d.getDay() + 6) % 7]}
              </Txt>
              <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: sel ? th.fg : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>
      <Txt size={13} opacity={streak.current ? 1 : O.muted} num style={{ marginTop: 10 }} accessibilityLiveRegion="polite">
        {streak.current ? t.today.streak(streak.current) : t.today.streakStart}
        {streak.best > streak.current ? (
          <Txt size={13} opacity={O.muted} num>
            {`  ·  ${t.today.streakBest(streak.best)}`}
          </Txt>
        ) : null}
      </Txt>
    </View>
  );
}

function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Pressable>
  );
}

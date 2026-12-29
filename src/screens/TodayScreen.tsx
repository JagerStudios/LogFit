import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Logo } from '../brand/Logo';
import { useStore } from '../data/store';
import { EntryForm, type EntryFormHandle } from '../ui/EntryForm';
import { IconChevron, IconSliders, IconWeight } from '../ui/Icons';
import { Txt } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { useNav } from '../ui/nav';
import { dotSpec, isWeighIn } from '../ui/dots';
import { addDays, fromKey, longDate, toKey, todayKey, weekdayMon } from '../lib/date';
import { logStreak } from '../lib/streak';
import { requestReminderPermission } from '../lib/notify';
import { DayDone } from '../ui/DayDone';
import { SmallButton } from '../ui/SmallButton';
import { t } from '../i18n';

export function TodayScreen() {
  const th = useTheme();
  const { focusNonce, focusDay, settings, updateSettings, data } = useStore();
  const { openSettings, openWeighIn } = useNav();
  const form = useRef<EntryFormHandle>(null);
  const today = todayKey();
  // The day being edited; defaults to today, can step back to past days.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && picked < today ? picked : today;
  const isToday = date === today;
  // Mondays only, until the weight is in: the way in for people who don't get the notification.
  const weighInDue = settings.weightNudge && weekdayMon(fromKey(today)) === 0 && data.entries[today]?.weightKg == null;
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
        <IconButton label={t.settings.open} onPress={openSettings}>
          <IconSliders />
        </IconButton>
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

      {weighInDue && (
        <Pressable
          onPress={openWeighIn}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderWidth: 1, borderColor: th.a(O.line), borderRadius: 14, paddingHorizontal: 16, marginTop: 8 }}
        >
          <IconWeight size={18} color={th.yellow} />
          <Txt size={14} weight="medium" style={{ flex: 1 }}>
            {t.weighIn.row}
          </Txt>
          <IconChevron dir="right" size={16} color={th.a(O.muted)} />
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, marginLeft: -12 }}>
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
      {/* Weight is weekly: it has its own card (WeighIn) and stays editable in the calendar. */}
      <EntryForm ref={form} key={date} date={date} />
      {isToday && <DayDone key={`done-${today}`} date={today} />}

      <WeekStrip selected={date} onPick={(k) => setPicked(k === today ? null : k)} />
    </ScrollView>
  );
}

function WeekStrip({ selected, onPick }: { selected: string; onPick: (k: string) => void }) {
  const th = useTheme();
  const { data } = useStore();
  const { go } = useNav();
  const todayStr = todayKey();
  const today = fromKey(todayStr);
  const streak = logStreak(data.entries, todayStr);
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
          const spec = dotSpec(th, data.entries[k], false, isWeighIn(data.entries, k))!;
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
      {streak.current > 0 && (
        <Txt size={12} opacity={O.faint} style={{ marginTop: 2 }}>
          {streak.restUsed ? t.today.restUsed : t.today.restFree}
        </Txt>
      )}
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

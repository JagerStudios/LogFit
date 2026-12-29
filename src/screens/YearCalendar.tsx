import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, View, type GestureResponderEvent, type ScrollViewInstance } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { useStore } from '../data/store';
import type { DayEntry } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { EntryForm } from '../ui/EntryForm';
import { IconChevron } from '../ui/Icons';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O, type Theme } from '../ui/theme';
import { useNav } from '../ui/nav';
import { CELL, dotSpec, isWeighIn, weighInColor } from '../ui/dots';
import { dur, DUR, useScreenReader } from '../ui/motion';
import { addDays, fromKey, longDate, toKey, todayKey, weekdayMon, type DayKey } from '../lib/date';
import { fmtInt } from '../lib/format';
import { t } from '../i18n';

const PAD = 24; // screen edge padding
const LEFT = 18; // weekday label gutter, fixed outside the scroller
const TOP = 18; // month label row

interface YearLayout {
  year: number;
  offset: number; // weekday of Jan 1 (Mon = 0)
  days: number;
  cols: number;
}

const layoutFor = (year: number): YearLayout => {
  const jan1 = new Date(year, 0, 1);
  const offset = weekdayMon(jan1);
  const days = (new Date(year + 1, 0, 1).getTime() - jan1.getTime()) / 86400000;
  return { year, offset, days: Math.round(days), cols: Math.ceil((Math.round(days) + offset) / 7) };
};

const cellOf = (L: YearLayout, dayIndex: number) => {
  const i = dayIndex + L.offset;
  return { col: Math.floor(i / 7), row: i % 7 };
};

const dayIndexOf = (k: DayKey) => {
  const d = fromKey(k);
  return Math.round((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000);
};

/**
 * Your year at a glance (Profile): one year grid with prev/next year, tap a day to edit it.
 * Sits inside the Profile scroller, so it bleeds to the screen edges itself.
 */
export function YearCalendar() {
  const th = useTheme();
  const { data } = useStore();
  const today = todayKey();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [selected, setSelected] = useState<DayKey | null>(null);

  const firstYear = useMemo(() => {
    const keys = Object.keys(data.entries);
    return keys.length ? Math.min(thisYear, ...keys.map((k) => Number(k.slice(0, 4)))) : thisYear;
  }, [data.entries, thisYear]);

  const summary = useMemo(() => {
    let days = 0;
    let workouts = 0;
    for (const e of Object.values(data.entries)) {
      if (!e.date.startsWith(String(year))) continue;
      if (isLogged(e)) days++;
      if (didWorkout(e)) workouts++;
    }
    return { days, workouts };
  }, [data.entries, year]);

  const move = (d: number) => {
    setSelected(null);
    setYear((y) => y + d);
  };
  const toggle = (k: DayKey) => setSelected((s) => (s === k ? null : k));
  const canPrev = year > firstYear;
  const canNext = year < thisYear;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -8 }}>
        <Pressable disabled={!canPrev} onPress={() => move(-1)} accessibilityRole="button" accessibilityLabel={String(year - 1)} style={{ width: 44, height: 44, justifyContent: 'center', marginLeft: -6, opacity: canPrev ? 1 : O.ghost }}>
          <IconChevron dir="left" size={18} />
        </Pressable>
        <Txt size={15} weight="medium" num accessibilityRole="header">
          {year}
        </Txt>
        <Pressable disabled={!canNext} onPress={() => move(1)} accessibilityRole="button" accessibilityLabel={String(year + 1)} style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end', marginRight: -6, opacity: canNext ? 1 : O.ghost }}>
          <IconChevron dir="right" size={18} />
        </Pressable>
      </View>
      <View
        accessible
        accessibilityLabel={`${year}: ${summary.days} ${summary.days === 1 ? t.calendar.dayLogged : t.calendar.daysLogged}, ${summary.workouts} ${summary.workouts === 1 ? t.calendar.workout : t.calendar.workouts}`}
        style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}
      >
        <Txt size={28} weight="light" num>
          {fmtInt(summary.days)}
        </Txt>
        <Txt size={13} opacity={O.muted}>
          {' '}
          {summary.days === 1 ? t.calendar.dayLogged : t.calendar.daysLogged}
          {'   ·   '}
        </Txt>
        <Txt size={28} weight="light" num>
          {fmtInt(summary.workouts)}
        </Txt>
        <Txt size={13} opacity={O.muted}>
          {' '}
          {summary.workouts === 1 ? t.calendar.workout : t.calendar.workouts}
        </Txt>
      </View>
      <Legend th={th} />
      <View style={{ marginHorizontal: -PAD, marginTop: 6 }}>
        <YearGrid year={year} entries={data.entries} today={today} selected={selected} onSelect={toggle} />
        {selected && <DayCard date={selected} onMove={(k) => (k.startsWith(String(year)) ? setSelected(k) : setSelected(null))} today={today} />}
      </View>
    </View>
  );
}

function Legend({ th }: { th: Theme }) {
  const item = (label: string, e: DayEntry | undefined, ring?: boolean, weighIn?: boolean) => {
    const s = dotSpec(th, e, false, weighIn)!;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Svg width={14} height={14}>
          {ring && <Circle cx={7} cy={7} r={6} stroke={th.yellow} strokeWidth={1.2} fill="none" />}
          {s.ring && <Circle cx={7} cy={7} r={s.r + 2} stroke={s.ring} strokeWidth={1} fill="none" />}
          <Circle cx={7} cy={7} r={s.r} fill={s.fill} />
        </Svg>
        <Txt size={11} opacity={O.faint}>
          {label}
        </Txt>
      </View>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: 14, marginTop: 10, flexWrap: 'wrap' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {item(t.calendar.legend.empty, undefined)}
      {item(t.calendar.legend.logged, { date: '', kcal: 1 })}
      {item(t.calendar.legend.workout, { date: '', sport: 'weights' })}
      {item(t.calendar.legend.weighIn, { date: '', weightKg: 1 }, false, true)}
      {item(t.calendar.legend.today, { date: '', kcal: 1 }, true)}
    </View>
  );
}

export const YearGrid = memo(function YearGrid({
  year,
  entries,
  today,
  selected,
  onSelect,
}: {
  year: number;
  entries: Record<DayKey, DayEntry>;
  today: DayKey;
  selected: DayKey | null;
  onSelect: (k: DayKey) => void;
}) {
  const th = useTheme();
  const { lockSwipe } = useNav();
  const sr = useScreenReader();
  const L = useMemo(() => layoutFor(year), [year]);
  const width = L.cols * CELL;
  const [viewW, setViewW] = useState(0);
  const height = TOP + 7 * CELL;
  const scroll = useRef<ScrollViewInstance>(null);
  const todayIdx = today.startsWith(String(year)) ? dayIndexOf(today) : L.days - 1;
  const lastIdx = today.startsWith(String(year)) ? todayIdx : year < Number(today.slice(0, 4)) ? L.days - 1 : -1;

  // Open with today's week (or the year's end) at the right edge.
  useEffect(() => {
    if (!viewW) return;
    const x = (cellOf(L, todayIdx).col + 1) * CELL + PAD - viewW;
    requestAnimationFrame(() => scroll.current?.scrollTo({ x: Math.max(0, x), animated: false }));
  }, [L, todayIdx, viewW]);

  const dots = useMemo(() => {
    const out: React.ReactNode[] = [];
    const jan1 = new Date(year, 0, 1);
    for (let i = 0; i < L.days; i++) {
      const k = toKey(addDays(jan1, i));
      const spec = dotSpec(th, entries[k], i > lastIdx, isWeighIn(entries, k));
      if (!spec) continue;
      const { col, row } = cellOf(L, i);
      const cx = col * CELL + CELL / 2;
      const cy = TOP + row * CELL + CELL / 2;
      if (spec.ring) out.push(<Circle key={`r${i}`} cx={cx} cy={cy} r={spec.r + 2} stroke={spec.ring} strokeWidth={1} fill="none" />);
      out.push(<Circle key={i} cx={cx} cy={cy} r={spec.r} fill={spec.fill} />);
      if (k === today) out.push(<Circle key="today" cx={cx} cy={cy} r={7.2} stroke={th.yellow} strokeWidth={1.3} fill="none" />);
    }
    return out;
  }, [year, L, entries, th, lastIdx, today]);

  const monthLabels = useMemo(
    () =>
      t.monthsShort.map((m, mi) => {
        const idx = dayIndexOf(toKey(new Date(year, mi, 1)));
        const { col } = cellOf(L, idx);
        return (
          <SvgText key={m} x={col * CELL + 2} y={11} fontSize={10} fontFamily={FONTS.regular} fill={th.a(O.faint)}>
            {m}
          </SvgText>
        );
      }),
    [year, L, th],
  );

  const onPress = (ev: GestureResponderEvent) => {
    const { locationX, locationY } = ev.nativeEvent;
    const col = Math.floor(locationX / CELL);
    const row = Math.min(6, Math.max(0, Math.floor((locationY - TOP) / CELL)));
    if (col < 0) return;
    const idx = col * 7 + row - L.offset;
    if (idx < 0 || idx >= L.days || idx > lastIdx) return;
    onSelect(toKey(addDays(new Date(year, 0, 1), idx)));
  };

  // Selected-day highlight is a separate view so it can grow with a transform.
  const sel = selected ? cellOf(L, dayIndexOf(selected)) : null;
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!selected) return;
    scale.setValue(0.4);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 6 }).start();
    if (!dur(1)) scale.setValue(1);
  }, [selected, scale]);

  return (
    <View style={{ flexDirection: 'row', paddingLeft: PAD }}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={LEFT} height={height}>
        {[0, 2, 4].map((wd, i) => (
          <SvgText key={wd} x={0} y={TOP + i * 2 * CELL + 11} fontSize={9} fontFamily={FONTS.regular} fill={th.a(O.faint)}>
            {t.weekdaysShort[wd]}
          </SvgText>
        ))}
      </Svg>
      </View>
      <ScrollView
        ref={scroll}
        horizontal
        style={{ flex: 1 }}
        onLayout={(ev) => setViewW(Math.round(ev.nativeEvent.layout.width))}
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        onTouchStart={() => lockSwipe(true)}
        onTouchEnd={() => lockSwipe(false)}
        onTouchCancel={() => lockSwipe(false)}
        onScrollEndDrag={() => lockSwipe(false)}
      >
        <Pressable onPress={onPress} accessible={false} style={{ width: width + PAD, height } as any}>
          <View style={{ position: 'absolute', left: 0, top: 0, width, height }} pointerEvents="none">
            <Svg width={width} height={height}>
              {monthLabels}
              {dots}
            </Svg>
            {sel && (
              <Animated.View
                style={{
                  position: 'absolute',
                  left: sel.col * CELL - 4,
                  top: TOP + sel.row * CELL - 4,
                  width: CELL + 8,
                  height: CELL + 8,
                  borderRadius: (CELL + 8) / 2,
                  borderWidth: 1.5,
                  borderColor: th.fg,
                  backgroundColor: th.bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: [{ scale }],
                }}
              >
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: selected && isWeighIn(entries, selected) ? weighInColor(th) : th.fg }} />
              </Animated.View>
            )}
          </View>
          {sr && <A11yCells year={year} L={L} lastIdx={lastIdx} entries={entries} onSelect={onSelect} />}
        </Pressable>
      </ScrollView>
    </View>
  );
});

/** Invisible per-day targets, only mounted when a screen reader is running. */
function A11yCells({ year, L, lastIdx, entries, onSelect }: { year: number; L: YearLayout; lastIdx: number; entries: Record<DayKey, DayEntry>; onSelect: (k: DayKey) => void }) {
  const cells = [];
  const jan1 = new Date(year, 0, 1);
  for (let i = 0; i <= lastIdx; i++) {
    const k = toKey(addDays(jan1, i));
    const e = entries[k];
    const { col, row } = cellOf(L, i);
    const sport = e?.sport === 'weights' ? t.today.sportWeights : e?.sport === 'other' ? e.sportName || t.today.sportOther : undefined;
    cells.push(
      <Pressable
        key={k}
        accessibilityRole="button"
        accessibilityLabel={t.calendar.a11yDay(longDate(k), isLogged(e), sport)}
        onPress={() => onSelect(k)}
        style={{ position: 'absolute', left: col * CELL, top: TOP + row * CELL, width: CELL, height: CELL }}
      />,
    );
  }
  return <>{cells}</>;
}

function DayCard({ date, today, onMove }: { date: DayKey; today: DayKey; onMove: (k: DayKey) => void }) {
  const th = useTheme();
  const o = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(8)).current;
  useEffect(() => {
    o.setValue(0);
    y.setValue(8);
    Animated.parallel([
      Animated.timing(o, { toValue: 1, duration: dur(DUR.base), useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: dur(DUR.base), useNativeDriver: true }),
    ]).start();
  }, [date, o, y]);

  const prev = toKey(addDays(fromKey(date), -1));
  const next = toKey(addDays(fromKey(date), 1));
  const canNext = next <= today;

  return (
    <Animated.View style={{ opacity: o, transform: [{ translateY: y }], marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: th.a(O.line), borderRadius: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
      {/* Swallow taps so tapping inside the card doesn't close it. */}
      <Pressable accessible={false} onPress={() => {}} style={{ cursor: 'auto' } as any}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
          <Pressable onPress={() => onMove(prev)} accessibilityRole="button" accessibilityLabel={longDate(prev)} style={{ width: 44, height: 44, justifyContent: 'center' }}>
            <IconChevron dir="left" size={20} />
          </Pressable>
          <Txt size={15} weight="medium" accessibilityRole="header">
            {longDate(date)}
          </Txt>
          <Pressable
            disabled={!canNext}
            onPress={() => onMove(next)}
            accessibilityRole="button"
            accessibilityLabel={longDate(next)}
            style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end', opacity: canNext ? 1 : O.ghost }}
          >
            <IconChevron dir="right" size={20} />
          </Pressable>
        </View>
        <EntryForm key={date} date={date} compact showWeight />
      </Pressable>
    </Animated.View>
  );
}

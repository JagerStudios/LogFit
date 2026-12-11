import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, useWindowDimensions, View, type GestureResponderEvent, type ScrollViewInstance } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { useStore } from '../data/store';
import type { DayEntry } from '../data/types';
import { didWorkout, isLogged } from '../data/types';
import { EntryForm } from '../ui/EntryForm';
import { IconCalendar, IconChevron } from '../ui/Icons';
import { kcalTone, stepsTone } from '../lib/tone';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O, type Theme } from '../ui/theme';
import { useNav } from '../ui/nav';
import { CELL, dotSpec } from '../ui/dots';
import { dur, DUR, useScreenReader } from '../ui/motion';
import { addDays, daysInMonth, fromKey, longDate, monthLabel, toKey, todayKey, weekdayMon, type DayKey } from '../lib/date';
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

type Mode = 'months' | 'year';

export function CalendarScreen() {
  const th = useTheme();
  const { data, settings } = useStore();
  const [selected, setSelected] = useState<DayKey | null>(null);
  const [mode, setMode] = useState<Mode>('months');
  const today = todayKey();
  const now = fromKey(today);
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth();

  const years = useMemo(() => {
    const keys = Object.keys(data.entries);
    const first = keys.length ? Math.min(...keys.map((k) => Number(k.slice(0, 4)))) : thisYear;
    const ys: number[] = [];
    for (let y = thisYear; y >= Math.min(first, thisYear); y--) ys.push(y);
    return ys;
  }, [data.entries, thisYear]);

  // Oldest first, so the current month sits at the bottom and older months are a scroll up.
  const months = useMemo(() => {
    const keys = Object.keys(data.entries).filter((k) => isLogged(data.entries[k]));
    const first = keys.length ? keys.reduce((a, b) => (a < b ? a : b)) : today;
    let y = Number(first.slice(0, 4));
    let m = Number(first.slice(5, 7)) - 1;
    // Always offer a couple of months back, even for a new account.
    if (y * 12 + m > thisYear * 12 + thisMonth - 2) {
      y = thisYear;
      m = thisMonth - 2;
      if (m < 0) {
        m += 12;
        y -= 1;
      }
    }
    const out: { y: number; m: number }[] = [];
    while (y * 12 + m <= thisYear * 12 + thisMonth) {
      out.push({ y, m });
      if (++m === 12) {
        m = 0;
        y++;
      }
    }
    return out;
  }, [data.entries, today, thisYear, thisMonth]);

  const yearSummary = useMemo(() => {
    let days = 0;
    let workouts = 0;
    for (const e of Object.values(data.entries)) {
      if (!e.date.startsWith(String(thisYear))) continue;
      if (isLogged(e)) days++;
      if (didWorkout(e)) workouts++;
    }
    return { days, workouts };
  }, [data.entries, thisYear]);

  const monthSum = useMemo(() => monthSummary(data.entries, thisYear, thisMonth), [data.entries, thisYear, thisMonth]);

  const toggle = (k: DayKey) => setSelected((s) => (s === k ? null : k));
  const switchMode = () => {
    setSelected(null);
    setMode((m) => (m === 'months' ? 'year' : 'months'));
  };

  // Month view stays pinned to the bottom (this month) until the user scrolls it, so late-arriving data doesn't leave it on an old month.
  const scroll = useRef<ScrollViewInstance>(null);
  const pinned = useRef(true);
  useEffect(() => {
    pinned.current = true;
  }, [mode]);

  const kcalColor = monthSum.kcal == null ? undefined : kcalTone(th, settings.goals)(monthSum.kcal);
  const stepsColor = monthSum.steps == null ? undefined : stepsTone(th, settings.goals)(monthSum.steps);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt size={13} weight="medium" opacity={O.muted}>
            {mode === 'months' ? t.calendar.thisMonth : t.calendar.thisYear}
          </Txt>
          <Pressable
            onPress={switchMode}
            accessibilityRole="button"
            accessibilityLabel={mode === 'months' ? t.calendar.showYear : t.calendar.showMonths}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: th.a(O.line) }}
          >
            <IconCalendar size={16} />
            <Txt size={13} weight="medium">
              {mode === 'months' ? t.calendar.yearView : t.calendar.monthView}
            </Txt>
          </Pressable>
        </View>
        {mode === 'months' ? (
          <View
            accessible
            accessibilityLabel={`${t.calendar.thisMonth}: ${monthSum.workouts} ${monthSum.workouts === 1 ? t.calendar.workout : t.calendar.workouts}, ${monthSum.kcal != null ? `${monthSum.kcal} ${t.calendar.kcalAvg}` : ''}, ${monthSum.steps != null ? `${monthSum.steps} ${t.calendar.stepsAvg}` : ''}`}
            style={{ flexDirection: 'row', marginTop: 6, gap: 8 }}
          >
            <Stat value={fmtInt(monthSum.workouts)} label={monthSum.workouts === 1 ? t.calendar.workout : t.calendar.workouts} />
            <Stat value={monthSum.kcal != null ? fmtInt(monthSum.kcal) : '—'} label={t.calendar.kcalAvg} color={kcalColor} />
            <Stat value={monthSum.steps != null ? fmtInt(monthSum.steps) : '—'} label={t.calendar.stepsAvg} color={stepsColor} />
          </View>
        ) : (
          <View
            accessible
            accessibilityLabel={`${t.calendar.thisYear}: ${yearSummary.days} ${yearSummary.days === 1 ? t.calendar.dayLogged : t.calendar.daysLogged}, ${yearSummary.workouts} ${yearSummary.workouts === 1 ? t.calendar.workout : t.calendar.workouts}`}
            style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 2 }}
          >
            <Txt size={32} weight="light" num>
              {fmtInt(yearSummary.days)}
            </Txt>
            <Txt size={14} opacity={O.muted}>
              {' '}
              {yearSummary.days === 1 ? t.calendar.dayLogged : t.calendar.daysLogged}
              {'   ·   '}
            </Txt>
            <Txt size={32} weight="light" num>
              {fmtInt(yearSummary.workouts)}
            </Txt>
            <Txt size={14} opacity={O.muted}>
              {' '}
              {yearSummary.workouts === 1 ? t.calendar.workout : t.calendar.workouts}
            </Txt>
          </View>
        )}
        <Legend th={th} />
      </View>

      <ScrollView
        key={mode}
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1 }}
        onScrollBeginDrag={() => (pinned.current = false)}
        onContentSizeChange={() => {
          // Next frame: the new content has to be laid out before it can be scrolled to.
          if (mode === 'months' && pinned.current) requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
        }}
      >
        <Pressable onPress={() => setSelected(null)} accessible={false} style={{ flexGrow: 1, cursor: 'auto' } as any}>
          {mode === 'months'
            ? months.map(({ y, m }) => {
                const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
                const sel = selected?.startsWith(prefix) ? selected : null;
                return (
                  <View key={prefix} style={{ marginTop: 20 }}>
                    <MonthGrid year={y} month={m} entries={data.entries} today={today} selected={sel} onSelect={toggle} />
                    {sel && <DayCard date={sel} onMove={setSelected} today={today} />}
                  </View>
                );
              })
            : years.map((y) => (
                <View key={y} style={{ marginTop: 12 }}>
                  <Txt size={13} weight="semibold" style={{ paddingHorizontal: 24, marginBottom: 6 }} num>
                    {y}
                  </Txt>
                  <YearGrid year={y} entries={data.entries} today={today} selected={selected?.startsWith(String(y)) ? selected : null} onSelect={toggle} />
                  {selected?.startsWith(String(y)) && <DayCard date={selected} onMove={setSelected} today={today} />}
                </View>
              ))}
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt size={28} weight="light" num color={color} numberOfLines={1}>
        {value}
      </Txt>
      <Txt size={12} opacity={O.muted} numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}

/** Workouts plus average kcal and steps over the days that have them. */
function monthSummary(entries: Record<DayKey, DayEntry>, y: number, m: number) {
  const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  let workouts = 0;
  let kcal = 0;
  let kcalDays = 0;
  let steps = 0;
  let stepDays = 0;
  for (const e of Object.values(entries)) {
    if (!e.date.startsWith(prefix)) continue;
    if (didWorkout(e)) workouts++;
    if (e.kcal != null) {
      kcal += e.kcal;
      kcalDays++;
    }
    if (e.steps != null) {
      steps += e.steps;
      stepDays++;
    }
  }
  return { workouts, kcal: kcalDays ? Math.round(kcal / kcalDays) : null, steps: stepDays ? Math.round(steps / stepDays) : null };
}

const MonthGrid = memo(function MonthGrid({
  year,
  month,
  entries,
  today,
  selected,
  onSelect,
}: {
  year: number;
  month: number;
  entries: Record<DayKey, DayEntry>;
  today: DayKey;
  selected: DayKey | null;
  onSelect: (k: DayKey) => void;
}) {
  const th = useTheme();
  const { width } = useWindowDimensions();
  const cellW = Math.floor((width - PAD * 2) / 7);
  const days = daysInMonth(year, month);
  const lead = weekdayMon(new Date(year, month, 1));
  const sum = useMemo(() => monthSummary(entries, year, month), [entries, year, month]);
  const line = [
    `${sum.workouts} ${sum.workouts === 1 ? t.calendar.workout : t.calendar.workouts}`,
    sum.kcal != null ? `${fmtInt(sum.kcal)} ${t.calendar.kcalAvg}` : null,
    sum.steps != null ? `${fmtInt(sum.steps)} ${t.calendar.stepsAvg}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < lead; i++) cells.push(<View key={`b${i}`} style={{ width: cellW, height: 46 }} />);
  for (let d = 1; d <= days; d++) {
    const k = toKey(new Date(year, month, d));
    const e = entries[k];
    const future = k > today;
    const spec = dotSpec(th, e, future);
    const isToday = k === today;
    const isSel = k === selected;
    const sport = e?.sport === 'weights' ? t.today.sportWeights : e?.sport === 'other' ? e.sportName || t.today.sportOther : undefined;
    cells.push(
      <Pressable
        key={k}
        disabled={future}
        onPress={() => onSelect(k)}
        accessibilityRole="button"
        accessibilityLabel={t.calendar.a11yDay(longDate(k), isLogged(e), sport)}
        accessibilityState={{ selected: isSel, disabled: future }}
        style={{ width: cellW, height: 46, alignItems: 'center', justifyContent: 'center' }}
      >
        <View
          style={{
            width: 38,
            height: 42,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            borderWidth: isSel || isToday ? 1.3 : 0,
            borderColor: isSel ? th.fg : th.yellow,
          }}
        >
          <Txt size={13} num weight={isToday ? 'semibold' : 'regular'} opacity={future ? O.ghost : isLogged(e) ? 1 : O.muted}>
            {d}
          </Txt>
          <View style={{ width: 12, height: 12, alignItems: 'center', justifyContent: 'center' }}>
            {spec && (
              <View
                style={{
                  width: spec.r * 2,
                  height: spec.r * 2,
                  borderRadius: spec.r,
                  backgroundColor: spec.fill,
                  ...(spec.ring ? { borderWidth: 1, borderColor: spec.ring } : null),
                }}
              />
            )}
          </View>
        </View>
      </Pressable>,
    );
  }

  return (
    <View style={{ paddingHorizontal: PAD }}>
      <Txt size={15} weight="semibold" accessibilityRole="header">
        {monthLabel(year, month)}
      </Txt>
      <Txt size={12} opacity={O.faint} num style={{ marginTop: 2, marginBottom: 8 }}>
        {line}
      </Txt>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {t.weekdaysShort.map((w, i) => (
          <Txt key={i} size={11} opacity={O.faint} style={{ width: cellW, textAlign: 'center' }}>
            {w}
          </Txt>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{cells}</View>
    </View>
  );
});

function Legend({ th }: { th: Theme }) {
  const item = (label: string, e: DayEntry | undefined, ring?: boolean) => {
    const s = dotSpec(th, e, false)!;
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
      const spec = dotSpec(th, entries[k], i > lastIdx);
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
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: th.fg }} />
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
          <Txt size={15} weight="semibold" accessibilityRole="header">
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

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useStore } from '../data/store';
import { BarChart, LineChart, type LinePoint } from '../ui/charts';
import { IconChevron } from '../ui/Icons';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { Txt } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { daysInMonth, fromKey, monthLabel, toKey, todayKey } from '../lib/date';
import { fmtDelta, fmtInt, fmtWeight } from '../lib/format';
import { kcalTone, stepsTone } from '../lib/tone';
import { t } from '../i18n';

export function StatsScreen() {
  const th = useTheme();
  const { data, weights, settings } = useStore();
  const { width: W } = useWindowDimensions();
  const chartW = Math.min(W, 640) - 48;
  const now = fromKey(todayKey());
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<number | null>(null);

  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const n = daysInMonth(ym.y, ym.m);
  const todayIdx = isCurrent ? now.getDate() - 1 : -1;
  const lastIdx = isCurrent ? todayIdx : n - 1;

  const month = useMemo(() => {
    const keys = Array.from({ length: n }, (_, i) => toKey(new Date(ym.y, ym.m, i + 1)));
    const entries = keys.map((k) => data.entries[k]);
    const kcal = entries.map((e) => e?.kcal);
    const steps = entries.map((e) => e?.steps);
    const points: LinePoint[] = entries.flatMap((e, i) => (e?.weightKg != null ? [{ i, kg: e.weightKg }] : []));
    const firstKey = keys[0];
    const prev = [...weights].reverse().find((w) => w.date < firstKey)?.kg;
    const stat = (arr: (number | undefined)[]) => {
      const v = arr.filter((x): x is number => x != null);
      const total = v.reduce((a, b) => a + b, 0);
      return v.length ? { avg: total / v.length, total, count: v.length } : null;
    };
    return { keys, kcal, steps, points, prev, kcalStat: stat(kcal), stepsStat: stat(steps) };
  }, [data.entries, weights, ym, n]);

  const move = (d: number) => {
    setSelected(null);
    setYm(({ y, m }) => {
      const nm = m + d;
      return { y: y + Math.floor(nm / 12), m: ((nm % 12) + 12) % 12 };
    });
  };

  const dayName = (i: number) => `${t.monthsShort[ym.m]} ${i + 1}`;
  const dayLong = (i: number) => `${t.months[ym.m]} ${i + 1}`;
  const empty = !month.kcalStat && !month.stepsStat && !month.points.length;

  const lastW = month.points[month.points.length - 1];
  const baseW = month.prev ?? month.points[0]?.kg;
  const changeW = lastW && baseW != null ? lastW.kg - baseW : undefined;

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      {/* Any tap outside a chart closes the open day. A responder, not a Pressable: the innermost one
          wins, so a tap on a chart never reaches this, and a scroll cancels it. */}
      <View
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => setSelected(null)}
        style={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: 48, alignItems: 'center' }}
      >
      <View style={{ width: chartW }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56 }}>
          <Pressable onPress={() => move(-1)} accessibilityRole="button" accessibilityLabel={t.stats.prevMonth} style={{ width: 44, height: 44, justifyContent: 'center' }}>
            <IconChevron dir="left" />
          </Pressable>
          <Txt size={15} weight="medium" accessibilityRole="header" accessibilityLiveRegion="polite">
            {monthLabel(ym.y, ym.m)}
          </Txt>
          <Pressable
            disabled={isCurrent}
            onPress={() => move(1)}
            accessibilityRole="button"
            accessibilityLabel={t.stats.nextMonth}
            accessibilityState={{ disabled: isCurrent }}
            style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end', opacity: isCurrent ? O.ghost : 1 }}
          >
            <IconChevron dir="right" />
          </Pressable>
        </View>

        {empty ? (
          <Txt size={15} opacity={O.muted} style={{ marginTop: 48 }} align="center">
            {t.stats.noEntries}
          </Txt>
        ) : (
          <>
            {/* Weight */}
            <Section title={t.stats.weight}>
              {month.points.length ? (
                <>
                  <View accessible accessibilityLabel={`${t.stats.weight} ${fmtWeight(lastW.kg)} ${t.units.kg}${changeW != null ? `, ${fmtDelta(changeW)} ${t.stats.thisMonth}` : ''}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                    <AnimatedNumber size={40} weight="light">
                      {fmtWeight(lastW.kg)}
                    </AnimatedNumber>
                    <Txt size={14} opacity={O.muted} num>
                      {t.units.kg}
                      {changeW != null && month.points.length + (month.prev != null ? 1 : 0) > 1 ? `  ·  ${fmtDelta(changeW)} ${t.stats.thisMonth}` : ''}
                    </Txt>
                  </View>
                  <LineChart
                    width={chartW}
                    n={n}
                    points={month.points}
                    prev={month.prev}
                    todayIdx={todayIdx}
                    selected={selected}
                    onSelect={setSelected}
                    label={(i, kg) => `${dayName(i)} · ${fmtWeight(kg)} ${t.units.kg}`}
                    a11yLabel={(i, kg) => `${dayLong(i)}, ${fmtWeight(kg)} ${t.units.kg}`}
                  />
                </>
              ) : (
                <Txt size={14} opacity={O.muted}>
                  {t.stats.noWeight}
                </Txt>
              )}
            </Section>

            <BarSection
              title={t.stats.calories}
              unit={t.units.kcal}
              stat={month.kcalStat}
              values={month.kcal}
              tone={kcalTone(th, settings.goals)}
              chartW={chartW}
              lastIdx={lastIdx}
              todayIdx={todayIdx}
              selected={selected}
              onSelect={setSelected}
              dayName={dayName}
              dayLong={dayLong}
            />
            <BarSection
              title={t.stats.steps}
              unit={t.units.steps}
              stat={month.stepsStat}
              values={month.steps}
              tone={stepsTone(th, settings.goals)}
              chartW={chartW}
              lastIdx={lastIdx}
              todayIdx={todayIdx}
              selected={selected}
              onSelect={setSelected}
              dayName={dayName}
              dayLong={dayLong}
            />
          </>
        )}
      </View>
      </View>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 28 }}>
      <Txt size={13} weight="medium" opacity={O.muted} style={{ marginBottom: 2 }} accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </View>
  );
}

function BarSection({
  title,
  unit,
  stat,
  values,
  tone,
  chartW,
  lastIdx,
  todayIdx,
  selected,
  onSelect,
  dayName,
  dayLong,
}: {
  title: string;
  unit: string;
  stat: { avg: number; total: number } | null;
  values: (number | undefined)[];
  tone: (v: number) => string;
  chartW: number;
  lastIdx: number;
  todayIdx: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  dayName: (i: number) => string;
  dayLong: (i: number) => string;
}) {
  return (
    <Section title={title}>
      {stat ? (
        <>
          <View accessible accessibilityLabel={`${t.stats.avg} ${fmtInt(stat.avg)} ${unit}, ${t.stats.total} ${fmtInt(stat.total)}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
            <Txt size={14} opacity={O.muted}>
              {t.stats.avg}
            </Txt>
            <AnimatedNumber size={40} weight="light">
              {fmtInt(stat.avg)}
            </AnimatedNumber>
            <Txt size={14} opacity={O.muted} num>
              {unit}
              {'  ·  '}
              {t.stats.total} {fmtInt(stat.total)}
            </Txt>
          </View>
          <BarChart
            width={chartW}
            values={values}
            lastIdx={lastIdx}
            todayIdx={todayIdx}
            avg={stat.avg}
            tone={tone}
            selected={selected}
            onSelect={onSelect}
            label={(i, v) => `${dayName(i)} · ${v != null ? `${fmtInt(v)} ${unit}` : t.calendar.noData}`}
            a11yLabel={(i, v) => `${dayLong(i)}, ${v != null ? `${fmtInt(v)} ${unit}` : t.calendar.noData}`}
          />
        </>
      ) : (
        <Txt size={14} opacity={O.muted}>
          {t.stats.noEntries}
        </Txt>
      )}
    </Section>
  );
}

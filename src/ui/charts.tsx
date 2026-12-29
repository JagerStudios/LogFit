import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { Txt, FONTS } from './Txt';
import { useTheme, O } from './theme';
import { useNav } from './nav';
import { dur, DUR } from './motion';

const GUTTER = 34; // y-axis labels on the left
const AXIS_H = 20; // x-axis labels below

/** Up to `max` round gridline values strictly above `lo` and not above `hi`. */
export function niceTicks(lo: number, hi: number, max = 3) {
  const span = Math.max(hi - lo, 1e-6);
  const pow = 10 ** Math.floor(Math.log10(span));
  for (const m of [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10]) {
    const s = m * pow;
    const first = Math.floor(lo / s + 1e-9) + 1;
    const last = Math.floor(hi / s + 1e-9);
    if (last - first + 1 <= max) {
      const out: number[] = [];
      for (let k = first; k <= last; k++) out.push(Number((k * s).toFixed(4)));
      return out;
    }
  }
  return [];
}

const shortNum = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : `${v}`);

const X_LABELS = [1, 5, 10, 15, 20, 25, 30];

/** Touch → day index, with tab-swipe locked while dragging over the chart. */
function useScrub(width: number, n: number, selected: number | null, onSelect: (i: number | null) => void, pick?: (i: number) => number | null) {
  const { lockSwipe } = useNav();
  // The day that was open when the touch began; a plain second tap on it closes it.
  const [reopened, setReopened] = useState<number | null>(null);
  const slot = (width - GUTTER) / n;
  const at = (e: GestureResponderEvent) => {
    const i = Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX - GUTTER) / slot)));
    return pick ? pick(i) : i;
  };
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      lockSwipe(true);
      const i = at(e);
      setReopened(i === selected ? i : null);
      onSelect(i);
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const i = at(e);
      if (i !== reopened) setReopened(null);
      onSelect(i);
    },
    onResponderRelease: () => {
      lockSwipe(false);
      if (reopened !== null) onSelect(null);
    },
    onResponderTerminate: () => lockSwipe(false),
  };
}

function Tooltip({ x, width, text }: { x: number; width: number; text: string }) {
  const th = useTheme();
  const w = Math.min(170, text.length * 7 + 20);
  const left = Math.max(0, Math.min(width - w, x - w / 2));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -30, left, width: w, height: 24, borderRadius: 8, backgroundColor: th.fg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt size={12} weight="medium" color={th.bg} num numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}

export interface BarChartProps {
  width: number;
  height?: number;
  values: (number | undefined)[];
  /** Index of today within this month, or n-1 for past months, -1 for none. */
  lastIdx: number;
  todayIdx: number;
  avg?: number;
  tone: (v: number) => string;
  selected: number | null;
  onSelect: (i: number | null) => void;
  label: (i: number, v: number | undefined) => string;
  a11yLabel: (i: number, v: number | undefined) => string;
}

export function BarChart({ width, height = 132, values, lastIdx, todayIdx, avg, tone, selected, onSelect, label, a11yLabel }: BarChartProps) {
  const th = useTheme();
  const n = values.length;
  const plotW = width - GUTTER;
  const slot = plotW / n;
  const barW = Math.max(3, slot * 0.62);
  const dataMax = Math.max(0, ...values.map((v) => v ?? 0), avg ?? 0);
  const ticks = niceTicks(0, dataMax || 1);
  const top = Math.max(dataMax, ticks[ticks.length - 1] ?? 1) * 1.08 || 1;
  const y = (v: number) => height - (v / top) * height;

  // One animated value per day slot; they persist across months so bars glide.
  const anims = useRef(Array.from({ length: 31 }, () => new Animated.Value(0))).current;
  useEffect(() => {
    const d = dur(DUR.slow);
    Animated.parallel(
      anims.map((a, i) => {
        const v = i < n ? values[i] ?? 0 : 0;
        return Animated.timing(a, { toValue: v / top, duration: d, useNativeDriver: true });
      }),
    ).start();
  }, [values, top, n, anims]);

  const scrub = useScrub(width, n, selected, onSelect);

  return (
    <View style={{ width, height: height + AXIS_H, marginTop: 36 }} {...scrub}>
      <Svg width={width} height={height + AXIS_H} style={{ position: 'absolute' }}>
        {ticks.map((v) => (
          <React.Fragment key={v}>
            <Line x1={GUTTER} x2={width} y1={y(v)} y2={y(v)} stroke={th.a(O.ghost)} strokeWidth={1} />
            <SvgText x={0} y={y(v) + 3.5} fontSize={10} fontFamily={FONTS.regular} fill={th.a(O.faint)}>
              {shortNum(v)}
            </SvgText>
          </React.Fragment>
        ))}
        <Line x1={GUTTER} x2={width} y1={height} y2={height} stroke={th.a(O.line)} strokeWidth={1} />
        {values.map((v, i) =>
          v == null && i <= lastIdx ? <Circle key={i} cx={GUTTER + slot * i + slot / 2} cy={height - 3} r={1.4} fill={th.a(O.faint)} /> : null,
        )}
        {X_LABELS.filter((d) => d <= n).map((d) => (
          <SvgText key={d} x={GUTTER + slot * (d - 1) + slot / 2} y={height + 14} fontSize={10} fontFamily={FONTS.regular} fill={th.a(O.faint)} textAnchor="middle">
            {d}
          </SvgText>
        ))}
        {todayIdx >= 0 && <Line x1={GUTTER + slot * todayIdx + slot / 2} x2={GUTTER + slot * todayIdx + slot / 2} y1={height + 2} y2={height + 5} stroke={th.yellow} strokeWidth={2} strokeLinecap="round" />}
      </Svg>

      {values.map((v, i) => (
        <View
          key={i}
          accessible
          accessibilityLabel={a11yLabel(i, v)}
          style={{ position: 'absolute', left: GUTTER + slot * i, width: slot, height, top: 0, alignItems: 'center', justifyContent: 'flex-end' }}
          pointerEvents="none"
        >
          <Animated.View
            style={{
              width: barW,
              height,
              borderTopLeftRadius: Math.min(2, barW / 2),
              borderTopRightRadius: Math.min(2, barW / 2),
              backgroundColor: v != null ? tone(v) : 'transparent',
              opacity: selected == null || selected === i ? 1 : 0.22,
              transformOrigin: 'bottom',
              transform: [{ scaleY: anims[i] }],
            }}
          />
        </View>
      ))}

      {avg != null && (
        <Svg width={width} height={height} style={{ position: 'absolute' }} pointerEvents="none">
          <Line x1={GUTTER} x2={width} y1={y(avg)} y2={y(avg)} stroke={th.fg} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="3 4" />
        </Svg>
      )}

      {selected != null && selected < n && <Tooltip x={GUTTER + slot * selected + slot / 2} width={width} text={label(selected, values[selected])} />}
    </View>
  );
}

export interface LinePoint {
  i: number; // day index (0-based); -1 = carried from previous month
  kg: number;
}

export function LineChart({
  width,
  height = 132,
  n,
  points,
  prev,
  todayIdx,
  selected,
  onSelect,
  label,
  a11yLabel,
}: {
  width: number;
  height?: number;
  n: number;
  points: LinePoint[];
  prev?: number;
  todayIdx: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  label: (i: number, kg: number) => string;
  a11yLabel: (i: number, kg: number) => string;
}) {
  const th = useTheme();
  const plotW = width - GUTTER;
  const slot = plotW / n;
  const all = [...points.map((p) => p.kg), ...(prev != null ? [prev] : [])];
  const lo0 = Math.min(...all);
  const hi0 = Math.max(...all);
  const pad = Math.max(0.4, (hi0 - lo0) * 0.25);
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const ticks = niceTicks(lo, hi, 3);
  const pad2 = 8;
  const y = (v: number) => pad2 + (1 - (v - lo) / (hi - lo)) * (height - pad2 * 2);
  const x = (i: number) => GUTTER + slot * i + slot / 2;

  const d = points.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.kg).toFixed(1)}`).join(' ');
  const lead = prev != null && points.length ? `M${GUTTER} ${y(prev).toFixed(1)} L${x(points[0].i).toFixed(1)} ${y(points[0].kg).toFixed(1)}` : '';

  // Shape changes on month switch fade and settle (opacity/transform only).
  const o = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(6)).current;
  const sig = points.map((p) => `${p.i}:${p.kg}`).join('|');
  useEffect(() => {
    o.setValue(0.15);
    ty.setValue(6);
    Animated.parallel([
      Animated.timing(o, { toValue: 1, duration: dur(DUR.slow), useNativeDriver: true }),
      Animated.timing(ty, { toValue: 0, duration: dur(DUR.slow), useNativeDriver: true }),
    ]).start();
  }, [sig, o, ty]);

  const nearest = useMemo(() => {
    return (i: number) => {
      if (!points.length) return null;
      let best = points[0];
      for (const p of points) if (Math.abs(p.i - i) < Math.abs(best.i - i)) best = p;
      return best.i;
    };
  }, [points]);
  const scrub = useScrub(width, n, selected, onSelect, nearest);
  const selPoint = points.find((p) => p.i === selected);

  return (
    <View style={{ width, height: height + AXIS_H, marginTop: 36 }} {...scrub}>
      <Svg width={width} height={height + AXIS_H} style={{ position: 'absolute' }}>
        {ticks.map((v) => (
          <React.Fragment key={v}>
            <Line x1={GUTTER} x2={width} y1={y(v)} y2={y(v)} stroke={th.a(O.ghost)} strokeWidth={1} />
            <SvgText x={0} y={y(v) + 3.5} fontSize={10} fontFamily={FONTS.regular} fill={th.a(O.faint)}>
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </SvgText>
          </React.Fragment>
        ))}
        {X_LABELS.filter((dd) => dd <= n).map((dd) => (
          <SvgText key={dd} x={x(dd - 1)} y={height + 14} fontSize={10} fontFamily={FONTS.regular} fill={th.a(O.faint)} textAnchor="middle">
            {dd}
          </SvgText>
        ))}
        {todayIdx >= 0 && <Line x1={x(todayIdx)} x2={x(todayIdx)} y1={height + 2} y2={height + 5} stroke={th.yellow} strokeWidth={2} strokeLinecap="round" />}
        {selected != null && !selPoint && <Line x1={x(selected)} x2={x(selected)} y1={pad2} y2={height - pad2} stroke={th.a(O.line)} strokeWidth={1} />}
      </Svg>
      <Animated.View style={{ position: 'absolute', opacity: o, transform: [{ translateY: ty }] }} pointerEvents="none">
        <Svg width={width} height={height}>
          {lead ? <Path d={lead} stroke={th.a(O.faint)} strokeWidth={1.2} strokeDasharray="2 3" fill="none" /> : null}
          <Path d={d} stroke={th.fg} strokeWidth={1.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p) => (
            <Circle
              key={p.i}
              cx={x(p.i)}
              cy={y(p.kg)}
              r={p.i === selected ? 4.5 : 2.6}
              fill={p.i === selected ? th.fg : th.bg}
              stroke={th.fg}
              strokeWidth={1.4}
              opacity={selected == null || p.i === selected ? 1 : 0.35}
            />
          ))}
        </Svg>
      </Animated.View>
      {points.map((p) => (
        <View key={p.i} accessible accessibilityLabel={a11yLabel(p.i, p.kg)} pointerEvents="none" style={{ position: 'absolute', left: x(p.i) - slot / 2, width: slot, top: 0, height }} />
      ))}
      {selPoint && <Tooltip x={x(selPoint.i)} width={width} text={label(selPoint.i, selPoint.kg)} />}
    </View>
  );
}

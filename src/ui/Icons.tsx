import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

interface P {
  size?: number;
  color?: string;
  stroke?: number;
}

function Base({ size = 22, children }: { size?: number; children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {children}
    </Svg>
  );
}

const useC = (c?: string) => {
  const th = useTheme();
  return c ?? th.fg;
};

export function IconCalendar({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  const dots = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) dots.push(<Circle key={`${r}${k}`} cx={7 + k * 5} cy={7 + r * 5} r={1.15} fill={c} />);
  return (
    <Base size={size}>
      <Rect x={2.7} y={2.7} width={18.6} height={18.6} rx={4} stroke={c} strokeWidth={stroke} />
      {dots}
    </Base>
  );
}

export function IconToday({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={stroke} />
      <Circle cx={12} cy={12} r={3} fill={c} />
    </Base>
  );
}

export function IconStats({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Line x1={5} y1={20} x2={5} y2={13} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
      <Line x1={10} y1={20} x2={10} y2={5} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
      <Line x1={15} y1={20} x2={15} y2={10} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
      <Line x1={20} y1={20} x2={20} y2={15} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
    </Base>
  );
}

export function IconSun({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const r = (deg * Math.PI) / 180;
    return (
      <Line key={deg} x1={12 + Math.cos(r) * 7.5} y1={12 + Math.sin(r) * 7.5} x2={12 + Math.cos(r) * 9.5} y2={12 + Math.sin(r) * 9.5} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
    );
  });
  return (
    <Base size={size}>
      <Circle cx={12} cy={12} r={4.2} stroke={c} strokeWidth={stroke} />
      {rays}
    </Base>
  );
}

export function IconMoon({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" stroke={c} strokeWidth={stroke} strokeLinejoin="round" />
    </Base>
  );
}

export function IconSliders({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Line x1={4} y1={8} x2={20} y2={8} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
      <Line x1={4} y1={16} x2={20} y2={16} stroke={c} strokeWidth={stroke} strokeLinecap="round" />
      <Circle cx={9} cy={8} r={2.2} fill={useTheme().bg} stroke={c} strokeWidth={stroke} />
      <Circle cx={15} cy={16} r={2.2} fill={useTheme().bg} stroke={c} strokeWidth={stroke} />
    </Base>
  );
}

export function IconChevron({ size, color, stroke = 1.4, dir = 'left' }: P & { dir?: 'left' | 'right' }) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path d={dir === 'left' ? 'M14.5 6 8.5 12l6 6' : 'M9.5 6l6 6-6 6'} stroke={c} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </Base>
  );
}

export function IconCheck({ size = 14, color, stroke = 1.6 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path d="M5 12.5 10 17.5 19 7" stroke={c} strokeWidth={stroke * 1.4} strokeLinecap="round" strokeLinejoin="round" />
    </Base>
  );
}

export function IconClose({ size = 16, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path d="M6 6l12 12M18 6 6 18" stroke={c} strokeWidth={stroke * 1.3} strokeLinecap="round" />
    </Base>
  );
}

/** Sneaker, side view: the Walk tab. */
export function IconShoe({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path d="M3.5 16.5V8a1 1 0 0 1 1-1h3.2c.5 2 1.7 3 3.4 3h1.4l6.7 3a3.6 3.6 0 0 1 2.3 3.3v.2z" stroke={c} strokeWidth={stroke} strokeLinejoin="round" />
      <Path d="M2.5 16.5h19v.9a2.1 2.1 0 0 1-2.1 2.1H4.6a2.1 2.1 0 0 1-2.1-2.1z" stroke={c} strokeWidth={stroke} strokeLinejoin="round" />
      <Path d="M12.4 10l1.1-1.9M15.2 11.2l1.1-1.9" stroke={c} strokeWidth={stroke} strokeLinecap="round" />
    </Base>
  );
}

/** Terminal window: the Logs tab. */
export function IconLogs({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Rect x={3.5} y={5} width={17} height={14} rx={2.5} stroke={c} strokeWidth={stroke} />
      <Path d="M7.5 10l2.5 2-2.5 2M12 15h4.5" stroke={c} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </Base>
  );
}

export function IconProfile({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Circle cx={12} cy={9} r={3.6} stroke={c} strokeWidth={stroke} />
      <Path d="M5 19.5c1.3-3.2 4-4.8 7-4.8s5.7 1.6 7 4.8" stroke={c} strokeWidth={stroke} strokeLinecap="round" />
    </Base>
  );
}

export function IconUserPlus({ size, color, stroke = 1.4 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Circle cx={10} cy={9} r={3.4} stroke={c} strokeWidth={stroke} />
      <Path d="M3.5 19.5c1.2-3 3.7-4.6 6.5-4.6s5.3 1.6 6.5 4.6M18.5 7v6M15.5 10h6" stroke={c} strokeWidth={stroke} strokeLinecap="round" />
    </Base>
  );
}

export function IconHeart({ size = 18, color, stroke = 1.4, filled }: P & { filled?: boolean }) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Path
        d="M12 19.5s-7-4.3-7-9.3A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.2c0 5-7 9.3-7 9.3Z"
        stroke={c}
        strokeWidth={stroke}
        strokeLinejoin="round"
        fill={filled ? c : 'none'}
      />
    </Base>
  );
}

/** Instagram glyph (outline), used next to a linked handle. */
export function IconInstagram({ size = 18, color, stroke = 1.5 }: P) {
  const c = useC(color);
  return (
    <Base size={size}>
      <Rect x={3.5} y={3.5} width={17} height={17} rx={5} stroke={c} strokeWidth={stroke} />
      <Circle cx={12} cy={12} r={3.9} stroke={c} strokeWidth={stroke} />
      <Circle cx={17.1} cy={6.9} r={1.1} fill={c} />
    </Base>
  );
}

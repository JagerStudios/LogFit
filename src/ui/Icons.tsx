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

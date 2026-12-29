import React from 'react';
import Svg, { Circle, Rect } from 'react-native-svg';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesColumn,
  CircleDot,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  LockKeyhole,
  NotebookText,
  SlidersHorizontal,
  UserPlus,
  UserRound,
  Weight,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from './theme';

/**
 * App icons, from Lucide (ISC licence). One stroke weight everywhere: `absoluteStrokeWidth`
 * keeps the line 1.5 px at every size, so a 14 px heart and a 22 px tab icon match.
 */
interface P {
  size?: number;
  color?: string;
  stroke?: number;
}

const STROKE = 1.5;

function make(Icon: LucideIcon, defaultSize = 22) {
  return function AppIcon({ size = defaultSize, color, stroke = STROKE }: P) {
    const th = useTheme();
    return <Icon size={size} color={color ?? th.fg} strokeWidth={stroke} absoluteStrokeWidth />;
  };
}

export const IconToday = make(CircleDot);
export const IconStats = make(ChartNoAxesColumn);
export const IconSliders = make(SlidersHorizontal);
export const IconCheck = make(Check, 14);
export const IconClose = make(X, 16);
export const IconShoe = make(Footprints);
export const IconLogs = make(NotebookText);
export const IconKcal = make(Flame);
export const IconSport = make(Dumbbell);
export const IconWeight = make(Weight);
export const IconProfile = make(UserRound);
export const IconUserPlus = make(UserPlus);
export const IconLock = make(LockKeyhole, 10);
const Left = make(ChevronLeft);
const Right = make(ChevronRight);

export function IconChevron({ dir = 'left', ...p }: P & { dir?: 'left' | 'right' }) {
  return dir === 'left' ? <Left {...p} /> : <Right {...p} />;
}

export function IconHeart({ size = 18, color, stroke = STROKE, filled }: P & { filled?: boolean }) {
  const th = useTheme();
  const c = color ?? th.fg;
  return <Heart size={size} color={c} fill={filled ? c : 'none'} strokeWidth={stroke} absoluteStrokeWidth />;
}

/** Instagram glyph (Lucide dropped brand icons), drawn on the same grid and stroke. */
export function IconInstagram({ size = 18, color, stroke = STROKE }: P) {
  const th = useTheme();
  const c = color ?? th.fg;
  const w = (stroke * 24) / size;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={2} y={2} width={20} height={20} rx={5} stroke={c} strokeWidth={w} />
      <Circle cx={12} cy={12} r={4} stroke={c} strokeWidth={w} />
      <Circle cx={17.5} cy={6.5} r={1} fill={c} />
    </Svg>
  );
}

import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import type { ThemeMode } from '../data/types';

export const SNOW = '#FFFAFA';
export const CARBON = '#0C0C0C';

export interface Theme {
  dark: boolean;
  bg: string;
  fg: string;
  /** Greys are only ever opacity variants of fg. */
  a: (opacity: number) => string;
  green: string;
  red: string;
  yellow: string;
}

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const make = (dark: boolean): Theme => {
  const fg = dark ? SNOW : CARBON;
  const [r, g, b] = hexToRgb(fg);
  return {
    dark,
    bg: dark ? CARBON : SNOW,
    fg,
    a: (o) => `rgba(${r},${g},${b},${o})`,
    // Accents tuned per background for >= 4.5:1 contrast on text.
    green: dark ? '#6FD69A' : '#1D7A45',
    red: dark ? '#FF8A80' : '#B3261E',
    yellow: dark ? '#F5CD4E' : '#8A6400',
  };
};

export const LIGHT = make(false);
export const DARK = make(true);

/** Standard opacities so hierarchy stays consistent. */
export const O = { muted: 0.62, faint: 0.38, line: 0.14, ghost: 0.08 } as const;

const ThemeCtx = createContext<Theme>(LIGHT);

export function useResolvedDark(mode: ThemeMode) {
  const sys = useColorScheme();
  return mode === 'system' ? sys === 'dark' : mode === 'dark';
}

export function ThemeProvider({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  const theme = useMemo(() => (dark ? DARK : LIGHT), [dark]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);

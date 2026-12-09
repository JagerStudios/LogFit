import { createContext, useContext } from 'react';

export type TabKey = 'logs' | 'calendar' | 'today' | 'profile' | 'stats';
export const TABS: TabKey[] = ['logs', 'calendar', 'today', 'stats', 'profile'];

interface Nav {
  go: (tab: TabKey) => void;
  /** Blocks the swipe-between-tabs gesture while a chart/grid is being touched. */
  lockSwipe: (locked: boolean) => void;
  openSettings: () => void;
}

export const NavCtx = createContext<Nav>({ go: () => {}, lockSwipe: () => {}, openSettings: () => {} });
export const useNav = () => useContext(NavCtx);

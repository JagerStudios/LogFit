import { createContext, useContext } from 'react';

export type TabKey = 'logs' | 'walk' | 'today' | 'profile' | 'stats';
export const TABS: TabKey[] = ['logs', 'walk', 'today', 'stats', 'profile'];

interface Nav {
  go: (tab: TabKey) => void;
  /** Blocks the swipe-between-tabs gesture while a chart/grid is being touched. */
  lockSwipe: (locked: boolean) => void;
  openSettings: () => void;
  /** The weekly weigh-in card. */
  openWeighIn: () => void;
}

export const NavCtx = createContext<Nav>({ go: () => {}, lockSwipe: () => {}, openSettings: () => {}, openWeighIn: () => {} });
export const useNav = () => useContext(NavCtx);

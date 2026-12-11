import React from 'react';
import { View } from 'react-native';
import type { WalkMapProps } from './WalkMap';

/** The native map library has no web build; the web demo shows a plain dark backdrop. */
export function WalkMap(_: WalkMapProps) {
  return <View style={{ flex: 1, backgroundColor: '#15171A' }} />;
}

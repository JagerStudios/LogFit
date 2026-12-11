import React, { useEffect, useMemo, useRef } from 'react';
import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type LngLatBounds } from '@maplibre/maplibre-react-native';
import { useNav } from './nav';
import { DARK } from './theme';
import type { Walk } from '../data/walks';

// OpenFreeMap: free OpenStreetMap vector tiles, no API key. Attribution stays visible (required).
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
// Before the first walk there is no route to show: open on Istanbul.
const START = { center: [28.98, 41.03] as [number, number], zoom: 10.5 };
const PAD = { top: 120, right: 40, bottom: 260, left: 40 };

export interface WalkMapProps {
  walks: Walk[];
  /** Route being recorded right now. */
  live: [number, number][] | null;
  selected: string | null;
}

function bounds(lines: [number, number][][]): LngLatBounds | null {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const l of lines)
    for (const [x, y] of l) {
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
  return w === Infinity ? null : [w, s, e, n];
}

/**
 * Dark base map with every walk drawn as a thin translucent line, so streets walked often
 * glow brighter. Touching the map pauses the swipe-between-tabs gesture.
 */
export function WalkMap({ walks, live, selected }: WalkMapProps) {
  const { lockSwipe } = useNav();
  const camera = useRef<CameraRef>(null);

  const routes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: walks.map((w) => ({
        type: 'Feature',
        properties: { o: selected ? (w.id === selected ? 1 : 0.12) : 0.38, w: w.id === selected ? 4 : 2.5 },
        geometry: { type: 'LineString', coordinates: w.line },
      })),
    }),
    [walks, selected],
  );

  const liveLine = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        live && live.length
          ? [
              ...(live.length > 1 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: live } }] : []),
              { type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: live[live.length - 1] } },
            ]
          : [],
    }),
    [live],
  );

  // Frame the selected walk, else all walks (once they load).
  const target = selected ? walks.filter((w) => w.id === selected) : walks;
  const frame = bounds(target.map((w) => w.line));
  const frameKey = frame?.join(',');
  useEffect(() => {
    if (live?.length || !frame) return;
    camera.current?.fitBounds(frame, { padding: PAD, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, !!live?.length]);

  // While recording, follow the newest point.
  const head = live?.[live.length - 1];
  useEffect(() => {
    if (head) camera.current?.easeTo({ center: head, zoom: 16, duration: 500 });
  }, [head]);

  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={STYLE}
      logo={false}
      compass={false}
      scaleBar={false}
      touchPitch={false}
      attribution
      attributionPosition={{ top: 8, right: 8 }}
      onTouchStart={() => lockSwipe(true)}
      onTouchEnd={() => lockSwipe(false)}
      onTouchCancel={() => lockSwipe(false)}
    >
      <Camera ref={camera} initialViewState={START} />
      <GeoJSONSource id="walks" data={routes}>
        <Layer
          id="walks-line"
          type="line"
          style={{ lineColor: DARK.fg, lineOpacity: ['get', 'o'], lineWidth: ['get', 'w'], lineCap: 'round', lineJoin: 'round' }}
        />
      </GeoJSONSource>
      <GeoJSONSource id="live" data={liveLine}>
        <Layer id="live-line" type="line" filter={['==', ['geometry-type'], 'LineString']} style={{ lineColor: DARK.yellow, lineWidth: 4, lineCap: 'round', lineJoin: 'round' }} />
        <Layer id="live-dot" type="circle" filter={['==', ['geometry-type'], 'Point']} style={{ circleColor: DARK.yellow, circleRadius: 6, circleStrokeColor: DARK.bg, circleStrokeWidth: 2 }} />
      </GeoJSONSource>
    </Map>
  );
}

import React, { useEffect, useMemo, useRef } from 'react';
import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type LngLatBounds } from '@maplibre/maplibre-react-native';
import { useNav } from './nav';
import { DARK } from './theme';
import type { Walk } from '../data/walks';

// OpenFreeMap: free OpenStreetMap vector tiles, no API key. Attribution stays visible (required).
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
// Opens on the whole world, then flies down to the phone's position (or the walks) once known.
const START = { center: [20, 25] as [number, number], zoom: 0.8 };
const NEAR = 15.5;
const PAD = { top: 120, right: 40, bottom: 260, left: 40 };

export interface WalkMapProps {
  walks: Walk[];
  /** Route being recorded right now. */
  live: [number, number][] | null;
  selected: string | null;
  /** The phone's current position, if location is allowed. */
  me: [number, number] | null;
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
export function WalkMap({ walks, live, selected, me }: WalkMapProps) {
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

  // The walk being recorded: a yellow trail behind a yellow dot. Line and dot use separate
  // sources (no geometry-type filters), so the trail draws as soon as there are two points.
  const liveLine = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: live && live.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: live } }] : [],
    }),
    [live],
  );
  const liveHead = live?.[live.length - 1] ?? (live ? me : null);
  const liveDot = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: liveHead ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: liveHead } }] : [],
    }),
    [liveHead],
  );

  const meDot = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: me && !live ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: me } }] : [],
    }),
    [me, live],
  );

  // Camera, in order of priority: follow a walk being recorded; frame a selected walk;
  // otherwise fly from the world view down to the phone once (or to all walks without location).
  const head = liveHead;
  const flown = useRef(false);
  const selFrame = selected ? bounds(walks.filter((w) => w.id === selected).map((w) => w.line)) : null;
  const allFrame = bounds(walks.map((w) => w.line));
  const selKey = selFrame?.join(',');
  const allKey = allFrame?.join(',');

  useEffect(() => {
    if (head) camera.current?.easeTo({ center: head, zoom: 16.5, duration: 600 });
  }, [head]);

  useEffect(() => {
    if (live) return;
    if (selFrame) {
      camera.current?.fitBounds(selFrame, { padding: PAD, duration: 800, easing: 'fly' });
      return;
    }
    if (me) {
      // First fix: a slow fly from space; later (e.g. after closing a selection): a short ease.
      camera.current?.flyTo({ center: me, zoom: NEAR, duration: flown.current ? 800 : 3200, easing: 'fly' });
      flown.current = true;
    } else if (allFrame) {
      camera.current?.fitBounds(allFrame, { padding: PAD, duration: 2400, easing: 'fly' });
    }
    // Only re-aim when the selection, the first fix or the set of walks changes, not on every GPS update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey, allKey, !!me, !!live]);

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
      <GeoJSONSource id="me" data={meDot}>
        <Layer id="me-halo" type="circle" style={{ circleColor: DARK.fg, circleOpacity: 0.18, circleRadius: 14 }} />
        <Layer id="me-dot" type="circle" style={{ circleColor: DARK.fg, circleRadius: 6, circleStrokeColor: DARK.bg, circleStrokeWidth: 2 }} />
      </GeoJSONSource>
      <GeoJSONSource id="trail" data={liveLine}>
        <Layer id="live-line" type="line" style={{ lineColor: DARK.yellow, lineWidth: 4, lineCap: 'round', lineJoin: 'round' }} />
      </GeoJSONSource>
      <GeoJSONSource id="trail-head" data={liveDot}>
        <Layer id="live-dot" type="circle" style={{ circleColor: DARK.yellow, circleRadius: 6, circleStrokeColor: DARK.bg, circleStrokeWidth: 2 }} />
      </GeoJSONSource>
    </Map>
  );
}

import React, { useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, View, useWindowDimensions, type ViewInstance } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Logo } from '../brand/Logo';
import { Button } from './Button';
import { Segmented } from './Segmented';
import { Sheet } from './Sheet';
import { Txt } from './Txt';
import { useTheme, O } from './theme';
import type { Walk } from '../data/walks';
import { DECIMAL_SEP } from '../lib/format';
import { canSaveToGallery, saveToGallery } from '../lib/mediaSaver';
import { t } from '../i18n';

type Mode = 'sticker' | 'photo';

// Artwork is laid out at this logical size and exported as a 1080x1920 Instagram story.
const W = 360;
const SIZE: Record<Mode, { h: number; out: [number, number] }> = {
  sticker: { h: 640, out: [1080, 1920] },
  photo: { h: 640, out: [1080, 1920] },
};
// Route box: small enough to leave the story's photo or background visible around it.
const ROUTE_W = 196;
const ROUTE_H = 210;
const WHITE = '#FFFAFA';
const SHADOW = { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } };

const km = (m: number) => (m / 1000).toFixed(2).replace('.', DECIMAL_SEP);
const duration = (ms: number) => {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

/** Fits [lng, lat] lines into a w×h box (equirectangular, corrected for latitude), as SVG point lists. */
function project(lines: [number, number][][], w: number, h: number): string[] {
  const all = lines.flat();
  if (!all.length) return [];
  const midLat = all.reduce((s, p) => s + p[1], 0) / all.length;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = all.map((p) => p[0] * kx);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min(w / (maxX - minX || 1e-9), h / (maxY - minY || 1e-9));
  const ox = (w - (maxX - minX) * scale) / 2;
  const oy = (h - (maxY - minY) * scale) / 2;
  return lines.map((l) => l.map(([lng, lat]) => `${(ox + (lng * kx - minX) * scale).toFixed(1)},${(oy + (maxY - lat) * scale).toFixed(1)}`).join(' '));
}

/** The shareable artwork: route pattern, time, distance, and the LogFit mark in a corner. */
function Art({ mode, walks, photo }: { mode: Mode; walks: Walk[]; photo: string | null }) {
  const h = SIZE[mode].h;
  const lines = useMemo(() => project(walks.map((w) => w.line), ROUTE_W, ROUTE_H - 14), [walks]);
  const dist = walks.reduce((s, w) => s + w.distance, 0);
  const time = walks.reduce((s, w) => s + (w.end - w.start), 0);
  const many = lines.length > 1;

  return (
    <View style={{ width: W, height: h, overflow: 'hidden' }}>
      {mode === 'photo' && photo && <Image source={{ uri: photo }} style={{ position: 'absolute', width: W, height: h }} resizeMode="cover" />}
      {mode === 'photo' && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * 0.55, backgroundColor: 'rgba(0,0,0,0.28)' }} />}

      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 40 }}>
        <Svg width={ROUTE_W} height={ROUTE_H} viewBox={`0 -7 ${ROUTE_W} ${ROUTE_H}`}>
          {lines.map((pts, i) => (
            <Polyline key={`s${i}`} points={pts} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={many ? 3.5 : 5} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {lines.map((pts, i) => (
            <Polyline key={i} points={pts} fill="none" stroke={WHITE} strokeOpacity={many ? 0.7 : 1} strokeWidth={many ? 1.75 : 2.8} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <Txt size={22} weight="light" num color={WHITE} style={SHADOW}>
              {km(dist)}
            </Txt>
            <Txt size={7} color={WHITE} style={[SHADOW, { opacity: 0.8 }]}>
              {t.walk.distance}
            </Txt>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Txt size={22} weight="light" num color={WHITE} style={SHADOW}>
              {duration(time)}
            </Txt>
            <Txt size={7} color={WHITE} style={[SHADOW, { opacity: 0.8 }]}>
              {t.walk.time}
            </Txt>
          </View>
        </View>
      </View>

      {/* In the flow (not absolute) so it can never overlap the numbers. */}
      <View style={{ paddingLeft: 22, paddingBottom: 20, paddingTop: 12 }}>
        <Logo size={20} color={WHITE} />
      </View>
    </View>
  );
}

/** Make an Instagram story overlay from one walk (or the whole pattern). */
export function WalkShareSheet({ walks, onClose }: { walks: Walk[] | null; onClose: () => void }) {
  const th = useTheme();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('photo');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const art = useRef<ViewInstance>(null);

  const h = SIZE[mode].h;
  const scale = Math.min(1, (width - 48) / W, 360 / h);

  const pick = async (camera: boolean) => {
    setErr(null);
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setErr(t.walk.cameraDenied);
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [9, 16], quality: 0.9 };
      const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
    } catch (e) {
      console.error('walk photo failed', e);
      setErr(`${t.walk.shareFailed} ${(e as Error).message}`);
    }
  };

  const mime = mode === 'photo' ? 'image/jpeg' : 'image/png';
  const capture = () => {
    const [ow, oh] = SIZE[mode].out;
    return captureRef(art, { format: mode === 'photo' ? 'jpg' : 'png', quality: 0.95, width: ow, height: oh, result: 'tmpfile' });
  };

  const share = async () => {
    setErr(null);
    setNote(null);
    setBusy(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error(t.walk.shareUnavailable);
      await Sharing.shareAsync(await capture(), { mimeType: mime, dialogTitle: t.walk.shareTitle });
    } catch (e) {
      console.error('share walk failed', e);
      setErr(`${t.walk.shareFailed} ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setErr(null);
    setNote(null);
    setSaving(true);
    try {
      const name = `LogFit-${new Date().toISOString().replace(/[:.]/g, '-')}.${mode === 'photo' ? 'jpg' : 'png'}`;
      await saveToGallery(await capture(), name, mime);
      setNote(t.walk.saved);
    } catch (e) {
      console.error('save walk failed', e);
      setErr(`${t.walk.saveFailed} ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={!!walks} onClose={onClose} title={t.walk.shareTitle} tall>
      {walks && (
        <>
          <Segmented<Mode>
            label={t.walk.shareTitle}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'sticker', label: t.walk.sticker },
              { value: 'photo', label: t.walk.withPhoto },
            ]}
          />
          {/* Preview: the artwork is drawn at full size and only scaled for display. */}
          <View style={{ alignSelf: 'center', width: W * scale, height: h * scale, borderRadius: 12, overflow: 'hidden', backgroundColor: mode === 'sticker' ? '#3A3D42' : '#15171A' }}>
            <View style={{ width: W, height: h, transform: [{ translateX: (W * scale - W) / 2 }, { translateY: (h * scale - h) / 2 }, { scale }] }}>
              <View ref={art} collapsable={false} style={{ width: W, height: h }}>
                <Art mode={mode} walks={walks} photo={photo} />
              </View>
            </View>
          </View>
          <Txt size={13} opacity={O.muted}>
            {mode === 'sticker' ? t.walk.stickerHint : t.walk.photoHint}
          </Txt>
          {mode === 'photo' && (
            <View style={{ flexDirection: 'row', gap: 20 }}>
              {Platform.OS !== 'web' && (
                <Pressable onPress={() => pick(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Txt size={15} weight="medium" style={{ textDecorationLine: 'underline' }}>
                    {t.walk.takePhoto}
                  </Txt>
                </Pressable>
              )}
              <Pressable onPress={() => pick(false)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Txt size={15} weight="medium" style={{ textDecorationLine: 'underline' }}>
                  {t.walk.pickPhoto}
                </Txt>
              </Pressable>
            </View>
          )}
          {err && (
            <Txt size={13} color={th.red} selectable>
              {err}
            </Txt>
          )}
          {note && (
            <Txt size={13} opacity={O.muted}>
              {note}
            </Txt>
          )}
          <Button primary label={t.walk.share} onPress={share} busy={busy} disabled={Platform.OS === 'web' || (mode === 'photo' && !photo)} />
          {canSaveToGallery && <Button label={t.walk.save} onPress={save} busy={saving} disabled={mode === 'photo' && !photo} />}
        </>
      )}
    </Sheet>
  );
}

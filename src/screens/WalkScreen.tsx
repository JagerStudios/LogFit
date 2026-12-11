import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useStore } from '../data/store';
import { useSteps } from '../data/steps';
import { useMyPosition, useWalks, walkDistance, type Walk } from '../data/walks';
import { WalkMap } from '../ui/WalkMap';
import { WalkShareSheet } from '../ui/WalkShare';
import { IconShoe } from '../ui/Icons';
import { Txt } from '../ui/Txt';
import { DARK, O } from '../ui/theme';
import { shortDate, toKey, todayKey } from '../lib/date';
import { DECIMAL_SEP, fmtInt } from '../lib/format';
import { openAppSettings } from '../lib/stepCounter';
import { t } from '../i18n';

// The map is always dark, whatever the app theme, so everything on it uses the dark palette.
const SNOW = DARK.fg;
const CARD = 'rgba(12,12,12,0.9)';
const LINE = 'rgba(255,250,250,0.14)';

const km = (m: number) => (m / 1000).toFixed(2).replace('.', DECIMAL_SEP);
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
};
/** min/km as m:ss, or — when too little distance to say. */
const pace = (ms: number, m: number) => (m < 50 ? '—' : clock((ms / m) * 1000));
const hm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Walk tab: record walks (Start/Finish) and see every route drawn on a dark map. */
export function WalkScreen({ active }: { active: boolean }) {
  const { data } = useStore();
  const counter = useSteps();
  const w = useWalks(!!counter?.on);
  const me = useMyPosition(active || w.recording);
  const here = me.pos ? ([me.pos.coords.longitude, me.pos.coords.latitude] as [number, number]) : null;
  const [selected, setSelected] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [sharing, setSharing] = useState<Walk[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const steps = data.entries[todayKey()]?.steps;

  // Live clock while recording.
  useEffect(() => {
    if (!w.recording) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [w.recording]);

  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  const live = useMemo(() => (w.active ? w.active.points.map(([lng, lat]) => [lng, lat] as [number, number]) : null), [w.active]);
  const liveDist = useMemo(() => (w.active ? walkDistance(w.active.points) : 0), [w.active]);
  const totalKm = useMemo(() => (w.walks ?? []).reduce((s, x) => s + x.distance, 0), [w.walks]);

  const startWalk = () => {
    setSelected(null);
    setNow(Date.now());
    w.start(me.pos, () => me.setGranted(true));
  };

  return (
    <View style={{ flex: 1, backgroundColor: DARK.bg }}>
      <WalkMap walks={w.walks ?? []} live={live} selected={selected} me={here} />

      <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 16, right: 16 }}>
        <View style={{ alignSelf: 'flex-start', backgroundColor: CARD, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
          <Txt size={22} weight="semibold" color={SNOW} accessibilityRole="header">
            {t.walk.title}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <IconShoe size={16} color={SNOW} />
            <Txt size={14} color={SNOW} num>
              {steps != null ? fmtInt(steps) : '—'}{' '}
              <Txt size={13} color={SNOW} style={{ opacity: O.muted }}>
                {t.walk.today}
              </Txt>
            </Txt>
          </View>
          {!!w.walks?.length && (
            <Txt size={12} color={SNOW} style={{ opacity: O.faint }}>
              {t.walk.walks(w.walks.length)} · {t.walk.total(km(totalKm))}
            </Txt>
          )}
        </View>
      </View>

      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: CARD, borderRadius: 20, padding: 16, gap: 12 }}>
        {!w.supported ? (
          <Txt size={13} color={SNOW} style={{ opacity: O.muted }}>
            {t.walk.noPhone}
          </Txt>
        ) : w.recording && w.active ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: DARK.red }} />
              <Txt size={13} weight="medium" color={SNOW} accessibilityLiveRegion="polite">
                {t.walk.recording}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <Stat value={clock(now - w.active.start)} label={t.walk.time} />
              <Stat value={km(liveDist)} label={t.walk.distance} />
              <Stat value={pace(now - w.active.start, liveDist)} label={t.walk.pace} />
            </View>
            <BigButton label={t.walk.stop} onPress={w.stop} busy={w.busy} />
          </>
        ) : (
          <>
            <BigButton label={t.walk.start} onPress={startWalk} busy={w.busy} icon />
            {w.walks === null ? (
              <ActivityIndicator color={SNOW} />
            ) : w.walks.length === 0 ? (
              <Txt size={13} color={SNOW} style={{ opacity: O.muted }}>
                {t.walk.empty}
              </Txt>
            ) : (
              <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                {w.walks.map((x) => (
                  <WalkRow
                    key={x.id}
                    w={x}
                    selected={x.id === selected}
                    armed={armed === x.id}
                    onPress={() => setSelected((s) => (s === x.id ? null : x.id))}
                    onShare={() => setSharing([x])}
                    onDelete={() => {
                      if (armed !== x.id) return setArmed(x.id);
                      setArmed(null);
                      setSelected(null);
                      w.remove(x.id);
                    }}
                  />
                ))}
              </ScrollView>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={11} color={SNOW} style={{ opacity: O.faint, flex: 1 }}>
                {t.walk.privacy}
              </Txt>
              {!!w.walks?.length && (
                <Pressable onPress={() => setSharing(w.walks)} accessibilityRole="button" hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
                  <Txt size={13} weight="medium" color={SNOW} style={{ textDecorationLine: 'underline' }}>
                    {t.walk.sharePattern}
                  </Txt>
                </Pressable>
              )}
            </View>
          </>
        )}
        {w.error && (
          <Pressable onPress={w.error === t.walk.denied ? openAppSettings : undefined} disabled={w.error !== t.walk.denied}>
            <Txt size={12} color={DARK.red} selectable>
              {w.error}
            </Txt>
          </Pressable>
        )}
      </View>
      <WalkShareSheet walks={sharing} onClose={() => setSharing(null)} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt size={26} weight="light" color={SNOW} num numberOfLines={1}>
        {value}
      </Txt>
      <Txt size={12} color={SNOW} style={{ opacity: O.muted }}>
        {label}
      </Txt>
    </View>
  );
}

function BigButton({ label, onPress, busy, icon }: { label: string; onPress: () => void; busy?: boolean; icon?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy }}
      style={({ pressed }) => ({
        height: 52,
        borderRadius: 14,
        backgroundColor: SNOW,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        opacity: pressed || busy ? 0.7 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={DARK.bg} />
      ) : (
        <>
          {icon && <IconShoe size={20} color={DARK.bg} />}
          <Txt size={16} weight="semibold" color={DARK.bg}>
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

function WalkRow({ w, selected, armed, onPress, onShare, onDelete }: { w: Walk; selected: boolean; armed: boolean; onPress: () => void; onShare: () => void; onDelete: () => void }) {
  const dur = w.end - w.start;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, borderTopColor: LINE, gap: 10 }}
    >
      <View style={{ width: 3, alignSelf: 'stretch', marginVertical: 10, borderRadius: 2, backgroundColor: selected ? SNOW : 'transparent' }} />
      <View style={{ flex: 1 }}>
        <Txt size={14} weight={selected ? 'semibold' : 'medium'} color={SNOW}>
          {shortDate(toKey(new Date(w.start)))} · {hm(w.start)}
        </Txt>
        <Txt size={12} color={SNOW} style={{ opacity: O.muted }} num>
          {km(w.distance)} {t.walk.distance} · {clock(dur)} · {pace(dur, w.distance)} {t.walk.pace}
          {w.steps != null ? ` · ${fmtInt(w.steps)} ${t.walk.steps}` : ''}
        </Txt>
      </View>
      {selected && (
        <Pressable onPress={onShare} accessibilityRole="button" hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
          <Txt size={13} weight="semibold" color={SNOW}>
            {t.walk.share}
          </Txt>
        </Pressable>
      )}
      {selected && (
        <Pressable onPress={onDelete} accessibilityRole="button" hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
          <Txt size={13} weight={armed ? 'semibold' : 'regular'} color={armed ? DARK.red : SNOW} style={{ opacity: armed ? 1 : O.muted }}>
            {armed ? t.walk.confirm : t.walk.delete}
          </Txt>
        </Pressable>
      )}
    </Pressable>
  );
}

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import { NumberField } from './NumberField';
import { Segmented } from './Segmented';
import { SavedTick } from './SavedTick';
import { Txt, FONTS } from './Txt';
import { useTheme, O } from './theme';
import { useStore } from '../data/store';
import { useSteps } from '../data/steps';
import type { DayEntry, SportType } from '../data/types';
import { addDays, fromKey, toKey, todayKey, type DayKey } from '../lib/date';
import { kcalTone, stepsTone } from '../lib/tone';
import { PLAUSIBLE } from '../config';
import { fmtInt } from '../lib/format';
import { t } from '../i18n';

const RECENT_DAYS = 14;

/** "Same as yesterday" and other recent calorie values (two weeks), three in all so they fit one row. */
function kcalSuggestions(entries: Record<DayKey, DayEntry>, date: DayKey) {
  const back = (i: number) => entries[toKey(addDays(fromKey(date), -i))]?.kcal;
  const prev = back(1);
  const others = Array.from({ length: RECENT_DAYS - 1 }, (_, i) => back(i + 2)).filter((v): v is number => !!v && v !== prev);
  const out = [...new Set(others)].slice(0, prev ? 2 : 3).map((v) => ({ value: v, label: fmtInt(v) }));
  if (prev) out.unshift({ value: prev, label: `${date === todayKey() ? t.today.sameAsYesterday : t.today.sameAsPrev} ${fmtInt(prev)}` });
  return out;
}

export interface EntryFormHandle {
  focusFirstEmpty: () => void;
}

/** kcal → steps → workout, auto-saved. Used by Today and by the calendar day card. */
export const EntryForm = forwardRef<EntryFormHandle, { date: DayKey; compact?: boolean; showWeight?: boolean }>(function EntryForm(
  { date, compact, showWeight },
  ref,
) {
  const th = useTheme();
  const { data, updateEntry, deleteEntry, sportNames, settings } = useStore();
  const goals = settings.goals;
  const counter = useSteps();
  const e: DayEntry = data.entries[date] ?? { date };
  const [saved, setSaved] = useState(0);
  const kcalRef = useRef<TextInputInstance>(null);
  const stepsRef = useRef<TextInputInstance>(null);
  const weightRef = useRef<TextInputInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);

  const save = (patch: Partial<DayEntry>) => {
    updateEntry(date, patch);
    setSaved((n) => n + 1);
  };

  useImperativeHandle(ref, () => ({
    focusFirstEmpty: () => {
      if (showWeight && e.weightKg == null) return weightRef.current?.focus();
      if (e.kcal == null) return kcalRef.current?.focus();
      if (e.steps == null) return stepsRef.current?.focus();
      if (e.sport === 'other' && !e.sportName) return nameRef.current?.focus();
    },
  }));

  const size = compact ? 28 : 44;

  return (
    <View>
      <View style={{ position: 'absolute', right: 0, top: 12, zIndex: 1 }}>
        <SavedTick nonce={saved} />
      </View>
      {showWeight && (
        <NumberField
          ref={weightRef}
          label={t.today.weightLabel}
          unit={t.units.kg}
          kind="decimal"
          value={e.weightKg}
          plausible={PLAUSIBLE.weightKg}
          size={size}
          onCommit={(v) => save({ weightKg: v })}
        />
      )}
      <NumberField
        ref={kcalRef}
        label={t.today.kcal}
        unit={t.units.kcal}
        value={e.kcal}
        tone={kcalTone(th, goals)}
        suggestions={compact || e.kcal != null ? undefined : kcalSuggestions(data.entries, date)}
        plausible={PLAUSIBLE.kcal}
        size={size}
        hint={compact ? undefined : `≤ ${fmtInt(goals.kcalMax)}`}
        onCommit={(v) => save({ kcal: v })}
      />
      <NumberField
        ref={stepsRef}
        label={t.today.steps}
        unit={t.units.steps}
        value={e.steps}
        tone={stepsTone(th, goals)}
        plausible={PLAUSIBLE.steps}
        size={size}
        muted={!!counter?.isAuto(date, e.steps)}
        hint={
          counter?.isAuto(date, e.steps)
            ? `${t.steps.auto}${compact ? '' : ` · ≥ ${fmtInt(goals.stepsMin)}`}`
            : compact
              ? undefined
              : `≥ ${fmtInt(goals.stepsMin)}`
        }
        onCommit={(v) => {
          counter?.markManual(date);
          save({ steps: v });
        }}
      />
      <View style={{ paddingTop: 12, gap: 10 }}>
        <Txt size={13} weight="medium" opacity={O.muted}>
          {t.today.sport}
        </Txt>
        <Segmented<SportType>
          label={t.today.sport}
          value={e.sport}
          onChange={(v) => {
            // Tapping the selected option again clears it.
            if (v === e.sport) return save({ sport: undefined });
            save({ sport: v });
            if (v === 'other' && !e.sportName) setTimeout(() => nameRef.current?.focus(), 50);
          }}
          options={[
            { value: 'none', label: t.today.sportNone },
            { value: 'weights', label: t.today.sportWeights },
            { value: 'other', label: t.today.sportOther },
          ]}
        />
        {e.sport === 'other' && (
          <OtherSport
            key={date}
            nameRef={nameRef}
            name={e.sportName}
            minutes={e.sportMinutes}
            suggestions={sportNames}
            onName={(sportName) => save({ sportName })}
            onMinutes={(sportMinutes) => save({ sportMinutes })}
          />
        )}
      </View>
      {data.entries[date] && <DeleteDay key={date} onDelete={() => deleteEntry(date)} />}
    </View>
  );
});

/** Two taps to delete, so a stray touch can't wipe a day. */
function DeleteDay({ onDelete }: { onDelete: () => void }) {
  const th = useTheme();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <Pressable
      onPress={() => (armed ? onDelete() : setArmed(true))}
      accessibilityRole="button"
      accessibilityLabel={armed ? t.today.confirmDelete : t.today.deleteDay}
      style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 16 }}
    >
      <Txt size={13} weight={armed ? 'medium' : 'regular'} color={armed ? th.red : th.a(O.faint)}>
        {armed ? t.today.confirmDelete : t.today.deleteDay}
      </Txt>
    </Pressable>
  );
}

function OtherSport({
  nameRef,
  name,
  minutes,
  suggestions,
  onName,
  onMinutes,
}: {
  nameRef: React.RefObject<TextInputInstance | null>;
  name?: string;
  minutes?: number;
  suggestions: string[];
  onName: (v: string | undefined) => void;
  onMinutes: (v: number | undefined) => void;
}) {
  const th = useTheme();
  const [n, setN] = useState(name ?? '');
  const [m, setM] = useState(minutes != null ? String(minutes) : '');
  const input = {
    fontFamily: FONTS.regular,
    fontSize: 16,
    color: th.fg,
    borderBottomWidth: 1,
    borderBottomColor: th.a(O.line),
    paddingVertical: 10,
    minHeight: 44,
  } as const;
  const shown = suggestions.filter((s) => s.toLowerCase() !== n.trim().toLowerCase());
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TextInput
          ref={nameRef}
          value={n}
          onChangeText={setN}
          onEndEditing={() => onName(n.trim() || undefined)}
          onBlur={() => onName(n.trim() || undefined)}
          placeholder={t.today.sportNamePlaceholder}
          placeholderTextColor={th.a(O.faint)}
          accessibilityLabel={t.today.sportNamePlaceholder}
          selectionColor={th.fg}
          style={[input, { flex: 2 }]}
        />
        <TextInput
          value={m}
          onChangeText={(s) => setM(s.replace(/[^0-9]/g, ''))}
          onBlur={() => onMinutes(m ? Number(m) : undefined)}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={t.units.min}
          placeholderTextColor={th.a(O.faint)}
          accessibilityLabel={t.today.minutesPlaceholder}
          selectionColor={th.fg}
          style={[input, { flex: 1, fontVariant: ['tabular-nums'] }]}
        />
      </View>
      {shown.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {shown.map((s) => (
            <Pressable
              key={s}
              onPress={() => {
                setN(s);
                onName(s);
              }}
              accessibilityRole="button"
              hitSlop={6}
              style={{ minHeight: 32, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: th.a(O.line) }}
            >
              <Txt size={13} opacity={O.muted}>
                {s}
              </Txt>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../data/store';
import type { DayEntry, Goals, ThemeMode } from '../data/types';
import { Segmented } from './Segmented';
import { Txt } from './Txt';
import { useTheme, O } from './theme';
import { SmallButton } from './SmallButton';
import { parseImport, pickTextFile, shareFile, toCSV, toJSON } from '../lib/io';
import { learnedTime, requestReminderPermission } from '../lib/notify';
import { todayKey } from '../lib/date';
import Constants from 'expo-constants';
import { useAccount } from '../data/account';
import { avatarUrl } from '../data/profile';
import { t } from '../i18n';
import { GOAL_RANGE } from '../config';
import { fmtInt } from '../lib/format';
import { useIsAdmin } from '../data/admin';
import { useSteps } from '../data/steps';
import { openAppSettings } from '../lib/stepCounter';
import { AdminPanel } from '../screens/AdminPanel';

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

function SwitchRow({ label, hint, value, disabled, onChange }: { label: string; hint: string; value: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, gap: 12, opacity: disabled ? O.faint : 1 }}>
      <View style={{ flex: 1 }}>
        <Txt size={15}>{label}</Txt>
        <Txt size={13} opacity={O.muted}>
          {hint}
        </Txt>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: th.a(O.line), true: th.fg }}
        thumbColor={th.bg}
        // react-native-web only: otherwise the active thumb is teal.
        {...({ activeThumbColor: th.bg } as object)}
        ios_backgroundColor={th.a(O.line)}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, data, replaceEntries } = useStore();
  const [msg, setMsg] = useState<string | null>(null);
  const r = settings.reminder;
  const [learned, setLearned] = useState<string | null>(null);
  useEffect(() => {
    if (visible) learnedTime().then(setLearned, (e) => console.error('learnedTime failed', e));
  }, [visible]);
  const auto = settings.learnTime && !!learned;
  const notifSwitch = async (patch: Partial<typeof settings>, on: boolean) => {
    if (on) await requestReminderPermission();
    updateSettings({ ...patch, notifAsked: true });
  };

  const shiftTime = (mins: number) => {
    const total = (((r.hour * 60 + r.minute + mins) % 1440) + 1440) % 1440;
    updateSettings({ reminder: { ...r, hour: Math.floor(total / 60), minute: total % 60 } });
  };

  const doImport = async () => {
    setMsg(null);
    try {
      const text = await pickTextFile();
      if (text == null) return;
      const rows = parseImport(text);
      // Merge: imported days overwrite days with the same date, others are kept.
      const merged: Record<string, DayEntry> = { ...data.entries };
      rows.forEach((e) => (merged[e.date] = e));
      replaceEntries(merged);
      setMsg(t.settings.imported(rows.length));
    } catch (e) {
      console.error('Import failed', e);
      setMsg(`${t.settings.importFailed} (${(e as Error).message})`);
    }
  };

  const stamp = todayKey();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' }} onPress={onClose} accessibilityLabel={t.settings.close} />
      <View
        accessibilityViewIsModal
        style={{ backgroundColor: th.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: th.a(O.line), maxHeight: '80%' }}
      >
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 24 + insets.bottom, gap: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt size={17} weight="medium" accessibilityRole="header">
              {t.settings.title}
            </Txt>
            <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Txt size={15} opacity={O.muted}>
                {t.settings.close}
              </Txt>
            </Pressable>
          </View>

          <AccountRow />
          <AdminRow />

          <View style={{ gap: 8 }}>
            <Txt size={13} weight="medium" opacity={O.muted}>
              {t.settings.theme}
            </Txt>
            <Segmented<ThemeMode>
              label={t.settings.theme}
              value={settings.theme}
              onChange={(theme) => updateSettings({ theme })}
              options={[
                { value: 'system', label: t.settings.system },
                { value: 'light', label: t.settings.light },
                { value: 'dark', label: t.settings.dark },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Txt size={13} weight="medium" opacity={O.muted}>
              {t.settings.goals}
            </Txt>
            <GoalRow k="kcalMax" label={t.settings.kcalGoal} prefix="≤ " unit={t.units.kcal} />
            <GoalRow k="stepsMin" label={t.settings.stepsGoal} prefix="≥ " unit={t.units.steps} />
          </View>

          <StepsSource />

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
              <Txt size={15}>{t.settings.reminder}</Txt>
              <Switch
                value={r.enabled}
                onValueChange={async (enabled) => {
                  if (enabled) await requestReminderPermission();
                  updateSettings({ reminder: { ...r, enabled }, notifAsked: true });
                }}
                trackColor={{ false: th.a(O.line), true: th.fg }}
                thumbColor={th.bg}
                // react-native-web only: otherwise the active thumb is teal.
                {...({ activeThumbColor: th.bg } as object)}
                ios_backgroundColor={th.a(O.line)}
                accessibilityLabel={t.settings.reminder}
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: r.enabled && !auto ? 1 : O.faint }}>
              <Txt size={15} opacity={O.muted}>
                {t.settings.reminderTime}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Stepper label={t.settings.earlier} text="−" onPress={() => shiftTime(-15)} disabled={!r.enabled || auto} />
                <Txt size={22} weight="light" num style={{ width: 72, textAlign: 'center' }} accessibilityLiveRegion="polite">
                  {auto ? learned : `${pad(r.hour)}:${pad(r.minute)}`}
                </Txt>
                <Stepper label={t.settings.later} text="+" onPress={() => shiftTime(15)} disabled={!r.enabled || auto} />
              </View>
            </View>
            <SwitchRow
              label={t.settings.learnTime}
              hint={t.settings.learnHint(learned)}
              value={settings.learnTime}
              disabled={!r.enabled}
              onChange={(learnTime) => updateSettings({ learnTime })}
            />
            <SwitchRow
              label={t.settings.weightNudge}
              hint={t.settings.weightNudgeHint}
              value={settings.weightNudge}
              disabled={!r.enabled}
              onChange={(weightNudge) => updateSettings({ weightNudge })}
            />
            <SwitchRow label={t.settings.weekly} hint={t.settings.weeklyHint} value={settings.weekly} onChange={(weekly) => notifSwitch({ weekly }, weekly)} />
            <SwitchRow
              label={t.settings.friendNotifs}
              hint={t.settings.friendNotifsHint}
              value={settings.friendNotifs}
              onChange={(friendNotifs) => notifSwitch({ friendNotifs }, friendNotifs)}
            />
          </View>

          <View style={{ gap: 10 }}>
            <Txt size={13} weight="medium" opacity={O.muted}>
              {t.settings.data}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <SmallButton label={t.settings.exportJson} onPress={() => shareFile(`logfit-${stamp}.json`, toJSON(data), 'application/json').catch((e) => setMsg(String(e)))} />
              <SmallButton label={t.settings.exportCsv} onPress={() => shareFile(`logfit-${stamp}.csv`, toCSV(data), 'text/csv').catch((e) => setMsg(String(e)))} />
              <SmallButton label={t.settings.import} onPress={doImport} />
            </View>
            {msg && (
              <Txt size={13} opacity={O.muted} accessibilityLiveRegion="polite">
                {msg}
              </Txt>
            )}
          </View>

          <DeleteAccount />

          <Txt size={12} opacity={O.faint} num>
            LogFit {Constants.expoConfig?.version ?? ''}
          </Txt>
        </ScrollView>
      </View>
    </Modal>
  );
}

function GoalRow({ k, label, prefix, unit }: { k: keyof Goals; label: string; prefix: string; unit: string }) {
  const { settings, updateSettings } = useStore();
  const { min, max, step } = GOAL_RANGE[k];
  const v = settings.goals[k];
  const set = (d: number) => updateSettings({ goals: { ...settings.goals, [k]: Math.min(max, Math.max(min, Math.round((v + d) / step) * step)) } });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt size={15} opacity={O.muted}>
        {label}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Stepper label={`${label}: ${t.settings.less}`} text="−" onPress={() => set(-step)} disabled={v <= min} />
        <Txt size={17} weight="light" num style={{ width: 96, textAlign: 'center' }} accessibilityLiveRegion="polite" accessibilityLabel={`${label} ${prefix}${fmtInt(v)} ${unit}`}>
          {`${prefix}${fmtInt(v)}`}
        </Txt>
        <Stepper label={`${label}: ${t.settings.more}`} text="+" onPress={() => set(step)} disabled={v >= max} />
      </View>
    </View>
  );
}

function Stepper({ label, text, onPress, disabled }: { label: string; text: string; onPress: () => void; disabled?: boolean }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: th.a(O.line), alignItems: 'center', justifyContent: 'center' }}
    >
      <Txt size={22} weight="light">
        {text}
      </Txt>
    </Pressable>
  );
}

/** Android: count steps with the phone's own step counter. Hidden where the build can't. */
function StepsSource() {
  const th = useTheme();
  const steps = useSteps();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  if (!steps?.supported) return null;
  const { sensor, on } = steps;
  const note = sensor === false ? t.steps.noSensor : denied ? t.steps.denied : t.steps.hint;

  const toggle = async (v: boolean) => {
    setDenied(false);
    if (!v) return steps.disable();
    setBusy(true);
    const ok = await steps.enable();
    setBusy(false);
    setDenied(!ok);
  };

  return (
    <View style={{ gap: 6 }}>
      <Txt size={13} weight="medium" opacity={O.muted}>
        {t.steps.title}
      </Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, gap: 12 }}>
        <Txt size={15} style={{ flex: 1 }}>
          {t.steps.toggle}
        </Txt>
        <Switch
          value={on}
          disabled={busy || !sensor}
          onValueChange={toggle}
          trackColor={{ false: th.a(O.line), true: th.fg }}
          thumbColor={th.bg}
          ios_backgroundColor={th.a(O.line)}
          accessibilityLabel={t.steps.toggle}
        />
      </View>
      <Txt size={12} opacity={O.faint}>
        {note}
      </Txt>
      {steps.error && (
        <Txt size={12} color={th.red} selectable>
          {t.steps.failed} {steps.error}
        </Txt>
      )}
      {denied && (
        <Pressable onPress={openAppSettings} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Txt size={13} weight="medium" style={{ textDecorationLine: 'underline' }}>
            {t.steps.openSettings}
          </Txt>
        </Pressable>
      )}
    </View>
  );
}

/** Only for admins (server-checked); opens the full-screen console. */
function AdminRow() {
  const admin = useIsAdmin();
  const [open, setOpen] = useState(false);
  if (!admin) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt size={15} weight="medium">
          {t.admin.open}
        </Txt>
        <Txt size={15} opacity={O.faint}>
          ›
        </Txt>
      </Pressable>
      <AdminPanel visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Signed-in user + sign out (two taps). Hidden on the web demo. */
function AccountRow() {
  const th = useTheme();
  const account = useAccount();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  if (!account) return null;
  const { profile, signOut } = account;
  const url = avatarUrl(profile.avatarPath);

  const onPress = async () => {
    if (!armed) return setArmed(true);
    setBusy(true);
    setErr(null);
    try {
      await signOut();
    } catch (e) {
      console.error('signOut failed', e);
      setErr(`${t.account.signOutFailed} (${(e as Error).message})`);
      setBusy(false);
      setArmed(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: th.a(O.line) }}>
          {url && <Image source={{ uri: url }} style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />}
        </View>
        <Txt size={15} weight="medium" style={{ flex: 1 }} numberOfLines={1}>
          @{profile.username}
        </Txt>
        <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt size={14} weight={armed ? 'medium' : 'regular'} color={armed ? th.red : th.a(O.muted)}>
            {armed ? t.account.confirmSignOut : t.account.signOut}
          </Txt>
        </Pressable>
      </View>
      {err && (
        <Txt size={12} color={th.red} selectable>
          {err}
        </Txt>
      )}
    </View>
  );
}

/** Two steps: the first tap explains what happens, the second deletes. */
function DeleteAccount() {
  const th = useTheme();
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!account) return null;

  const confirm = async () => {
    setBusy(true);
    setErr(null);
    try {
      await account.deleteAccount();
    } catch (e) {
      console.error('deleteAccount failed', e);
      setErr(`${t.account.deleteFailed} (${(e as Error).message})`);
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Txt size={14} color={th.red}>
          {t.account.delete}
        </Txt>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 10, borderWidth: 1, borderColor: th.red, borderRadius: 14, padding: 14 }}>
      <Txt size={15} weight="medium" color={th.red}>
        {t.account.deleteTitle}
      </Txt>
      <Txt size={13} opacity={O.muted}>
        {t.account.deleteBody}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <Pressable onPress={confirm} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt size={14} weight="medium" color={th.red}>
            {busy ? t.account.deleting : t.account.deleteConfirm}
          </Txt>
        </Pressable>
        <Pressable onPress={() => setOpen(false)} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt size={14} opacity={O.muted}>
            {t.account.deleteCancel}
          </Txt>
        </Pressable>
      </View>
      {err && (
        <Txt size={12} color={th.red} selectable>
          {err}
        </Txt>
      )}
    </View>
  );
}

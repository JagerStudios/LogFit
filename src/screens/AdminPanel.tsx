import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adminDeleteEntry, adminDeleteUser, adminEntries, adminUsers, type AdminEntry, type AdminUser } from '../data/admin';
import { useAccount } from '../data/account';
import { useStore } from '../data/store';
import { Avatar } from '../ui/Avatar';
import { IconChevron } from '../ui/Icons';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { shortDate } from '../lib/date';
import { DECIMAL_SEP, fmtInt, fmtWeight } from '../lib/format';
import { t } from '../i18n';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' });

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '-');

/** Two-tap destructive action: the first tap arms it for 3 s. Works on web too (no Alert). */
function useArm() {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return [armed, setArmed] as const;
}

/** Full-screen admin console. Every action is checked again on the server (private.is_admin). */
export function AdminPanel({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<AdminUser | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      setUsers(await adminUsers());
    } catch (e) {
      console.error('admin_users failed', e);
      setErr(`${t.admin.failed} ${(e as Error).message}`);
    }
  }, []);

  useEffect(() => {
    if (visible) load();
    else setOpen(null);
  }, [visible, load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!users || !s) return users;
    return users.filter((u) => (u.username ?? '').toLowerCase().includes(s) || (u.email ?? '').toLowerCase().includes(s));
  }, [users, q]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (open ? setOpen(null) : onClose())} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: th.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, paddingHorizontal: 16 }}>
          {open ? (
            <Pressable onPress={() => setOpen(null)} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <IconChevron size={18} dir="left" />
              <Txt size={15}>{t.admin.back}</Txt>
            </Pressable>
          ) : (
            <Txt size={22} weight="medium" accessibilityRole="header">
              {t.admin.title}
              {users ? (
                <Txt size={13} opacity={O.faint}>
                  {'  '}
                  {t.admin.users(users.length)}
                </Txt>
              ) : null}
            </Txt>
          )}
          <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt size={15} opacity={O.muted}>
              {t.admin.close}
            </Txt>
          </Pressable>
        </View>

        {open ? (
          <UserDetail
            u={open}
            onDeleted={() => {
              setUsers((cur) => cur?.filter((x) => x.id !== open.id) ?? cur);
              setOpen(null);
            }}
          />
        ) : (
          <>
            <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={t.admin.search}
                placeholderTextColor={th.a(O.faint)}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ height: 44, borderWidth: 1, borderColor: th.a(O.line), borderRadius: 12, paddingHorizontal: 14, color: th.fg, fontFamily: FONTS.regular, fontSize: 15 }}
              />
            </View>
            {err ? (
              <Pressable onPress={load} style={{ padding: 16 }}>
                <Txt size={13} color={th.red} selectable>
                  {err}
                </Txt>
              </Pressable>
            ) : !shown ? (
              <ActivityIndicator color={th.a(O.muted)} style={{ marginTop: 24 }} />
            ) : (
              <FlatList
                data={shown}
                keyExtractor={(u) => u.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 + insets.bottom }}
                renderItem={({ item: u }) => (
                  <Pressable
                    onPress={() => setOpen(u)}
                    accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: th.a(O.ghost) }}
                  >
                    <Avatar path={u.avatarPath} name={u.username} size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt size={15} weight="medium" numberOfLines={1} opacity={u.username ? 1 : O.muted}>
                        {u.username ? `@${u.username}` : t.admin.noUsername}
                      </Txt>
                      <Txt size={12} opacity={O.faint} numberOfLines={1}>
                        {u.email ?? '-'} · {u.provider ?? '-'}
                      </Txt>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Txt size={12} num>
                        {t.admin.days(u.daysLogged)}
                      </Txt>
                      <Txt size={11} opacity={O.faint} num>
                        {u.lastEntry ? shortDate(u.lastEntry) : '-'}
                      </Txt>
                    </View>
                  </Pressable>
                )}
              />
            )}
          </>
        )}
      </View>
    </Modal>
  );
}

function UserDetail({ u, onDeleted }: { u: AdminUser; onDeleted: () => void }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const me = useAccount()?.userId;
  const { settings } = useStore();
  const [entries, setEntries] = useState<AdminEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [armed, setArmed] = useArm();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setEntries(null);
    adminEntries(u.id)
      .then((r) => live && setEntries(r))
      .catch((e) => {
        console.error('admin_entries failed', e);
        if (live) setErr(`${t.admin.failed} ${(e as Error).message}`);
      });
    return () => {
      live = false;
    };
  }, [u.id]);

  const delEntry = async (date: string) => {
    if (armed !== date) return setArmed(date);
    setArmed(null);
    setErr(null);
    try {
      await adminDeleteEntry(u.id, date);
      setEntries((cur) => cur?.filter((e) => e.date !== date) ?? cur);
    } catch (e) {
      console.error('admin_delete_entry failed', e);
      setErr(`${t.admin.failed} ${(e as Error).message}`);
    }
  };

  const delUser = async () => {
    if (armed !== 'user') return setArmed('user');
    setArmed(null);
    setBusy(true);
    setErr(null);
    try {
      await adminDeleteUser(u.id);
      onDeleted();
    } catch (e) {
      console.error('admin_delete_user failed', e);
      setErr(`${t.admin.failed} ${(e as Error).message}`);
      setBusy(false);
    }
  };

  const facts: [string, string][] = [
    [t.admin.email, u.email ?? '-'],
    [t.admin.provider, u.provider ?? '-'],
    [t.admin.joined, day(u.createdAt)],
    [t.admin.lastSignIn, day(u.lastSignInAt)],
    [t.admin.birthDate, u.birthDate ?? '-'],
    [t.admin.consent, u.consentVersion != null ? String(u.consentVersion) : '-'],
    [t.admin.lastEntry, u.lastEntry ?? '-'],
    [t.profile.friends, String(u.friends)],
    [t.profile.instagram, u.instagram ? `@${u.instagram}` : '-'],
    ['ID', u.id],
  ];
  const mono = { fontFamily: MONO };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 + insets.bottom, gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar path={u.avatarPath} name={u.username} size={64} />
        <View style={{ flex: 1 }}>
          <Txt size={22} weight="medium" numberOfLines={1}>
            {u.username ? `@${u.username}` : t.admin.noUsername}
          </Txt>
          <Txt size={13} opacity={O.faint}>
            {t.admin.days(u.daysLogged)} · {t.admin.friends(u.friends)}
          </Txt>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        {facts.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
            <Txt size={13} opacity={O.faint} style={{ width: 110 }}>
              {k}
            </Txt>
            <Txt size={13} style={{ flex: 1 }} selectable>
              {v}
            </Txt>
          </View>
        ))}
      </View>

      {err && (
        <Txt size={13} color={th.red} selectable>
          {err}
        </Txt>
      )}

      <View style={{ gap: 4 }}>
        <Txt size={13} weight="medium" opacity={O.muted} accessibilityRole="header">
          {t.admin.entries}
          {entries ? ` · ${entries.length}` : ''}
        </Txt>
        <View style={{ flexDirection: 'row', paddingVertical: 4 }}>
          {[t.admin.date, t.units.kg, t.units.kcal, t.units.steps, t.logs.workout].map((h, i) => (
            <Txt key={h} size={11} opacity={O.faint} style={[mono, { flex: [1.3, 0.8, 0.9, 1, 1.3][i] }]} numberOfLines={1}>
              {h}
            </Txt>
          ))}
          <View style={{ width: 72 }} />
        </View>
        {!entries ? (
          !err && <ActivityIndicator color={th.a(O.muted)} />
        ) : entries.length === 0 ? (
          <Txt size={14} opacity={O.muted}>
            {t.admin.noEntries}
          </Txt>
        ) : (
          entries.map((e) => {
            const cells = [
              e.date.slice(2),
              e.weightKg != null ? fmtWeight(e.weightKg).replace('.', DECIMAL_SEP) : '-',
              e.kcal != null ? fmtInt(e.kcal) : '-',
              e.steps != null ? fmtInt(e.steps) : '-',
              e.sport === 'weights' ? t.today.sportWeights : e.sport === 'other' ? e.sportName || t.today.sportOther : '-',
            ];
            const colors = [undefined, undefined, e.kcal == null ? undefined : e.kcal > settings.goals.kcalMax ? th.red : th.green, e.steps == null ? undefined : e.steps < settings.goals.stepsMin ? th.red : th.green, undefined];
            const on = armed === e.date;
            return (
              <View key={e.date} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: 1, borderBottomColor: th.a(O.ghost) }}>
                {cells.map((c, i) => (
                  <Txt key={i} size={12} color={colors[i]} style={[mono, { flex: [1.3, 0.8, 0.9, 1, 1.3][i] }]} numberOfLines={1}>
                    {c}
                  </Txt>
                ))}
                <Pressable onPress={() => delEntry(e.date)} accessibilityRole="button" accessibilityLabel={`${t.admin.deleteEntry} ${e.date}`} style={{ width: 72, minHeight: 40, alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Txt size={12} weight={on ? 'medium' : 'regular'} color={on ? th.red : th.a(O.muted)}>
                    {on ? t.admin.confirm : t.admin.deleteEntry}
                  </Txt>
                </Pressable>
              </View>
            );
          })
        )}
      </View>

      {u.id !== me && (
        <Pressable
          onPress={delUser}
          disabled={busy}
          accessibilityRole="button"
          style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: th.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: armed === 'user' ? th.red : 'transparent' }}
        >
          {busy ? (
            <ActivityIndicator color={th.red} />
          ) : (
            <Txt size={15} weight="medium" color={armed === 'user' ? th.bg : th.red} style={{ textAlign: 'center' }}>
              {armed === 'user' ? t.admin.deleteUserConfirm : t.admin.deleteUser}
            </Txt>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

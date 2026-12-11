import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useAccount } from '../data/account';
import { useFriends } from '../data/friends';
import { useStore } from '../data/store';
import type { DayEntry } from '../data/types';
import { fetchEntries, fetchLatestWeight, listUsers, searchUsers, type PublicProfile } from '../data/social';
import { Avatar } from '../ui/Avatar';
import { IconInstagram, IconUserPlus } from '../ui/Icons';
import { Sheet } from '../ui/Sheet';
import { SmallButton } from '../ui/SmallButton';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { Onboarding } from './GateScreens';
import { YearCalendar, YearGrid } from './YearCalendar';
import { UserLog } from '../ui/LogCard';
import { todayKey, type DayKey } from '../lib/date';
import { DECIMAL_SEP, fmtDelta, fmtInt, fmtWeight } from '../lib/format';
import { weekRange, weekStats, type WeekStats } from '../lib/week';
import { t } from '../i18n';

const kg = (n: number) => `${fmtWeight(n).replace('.', DECIMAL_SEP)} ${t.units.kg}`;
const openInstagram = (u: string) => Linking.openURL(`https://instagram.com/${encodeURIComponent(u)}`).catch((e) => console.error('open instagram failed', e));

export function ProfileScreen({ active }: { active: boolean }) {
  const th = useTheme();
  const account = useAccount();
  const friends = useFriends();
  const { data } = useStore();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<PublicProfile | null>(null);
  const [week, setWeek] = useState<Record<string, Record<DayKey, DayEntry>>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [logKey, setLogKey] = useState(0);
  const today = todayKey();
  const { from, to } = weekRange(today);
  const friendIds = useMemo(() => friends?.friends.map((f) => f.other.id) ?? [], [friends?.friends]);

  const loadWeek = async () => {
    try {
      setWeek(await fetchEntries(friendIds, from, to));
    } catch (e) {
      console.error('fetch week failed', e);
    }
  };

  // Fresh likes each time the tab is opened.
  useEffect(() => {
    if (active) setLogKey((k) => k + 1);
  }, [active]);

  useEffect(() => {
    if (active && account) loadWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, account, friendIds.join(','), from]);

  if (!account || !friends) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
        <Txt size={14} opacity={O.muted}>
          {t.profile.signedOut}
        </Txt>
      </View>
    );
  }
  const { profile } = account;

  // Me from the local store (always current), friends from the server.
  const rows: { p: PublicProfile; me: boolean; s: WeekStats }[] = [
    { p: { id: account.userId, username: profile.username, avatarPath: profile.avatarPath, instagram: profile.instagram }, me: true, s: weekStats(data.entries, from, to) },
    ...friends.friends.map((f) => ({ p: f.other, me: false, s: weekStats(week[f.other.id], from, to) })),
  ].sort((a, b) => (b.s.steps ?? -1) - (a.s.steps ?? -1));

  return (
    <>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40, gap: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={th.a(O.muted)}
            onRefresh={async () => {
              setRefreshing(true);
              await friends.reload();
              await loadWeek();
              setLogKey((k) => k + 1);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56 }}>
          <Txt size={28} weight="semibold" accessibilityRole="header">
            {t.tabs.profile}
          </Txt>
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            accessibilityLabel={t.profile.addFriend}
            style={{ height: 44, paddingHorizontal: 12, marginRight: -12, flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <IconUserPlus size={22} />
            <Txt size={14} weight="medium">
              {t.profile.addFriend}
            </Txt>
          </Pressable>
        </View>

        {/* Me */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Avatar path={profile.avatarPath} name={profile.username} size={72} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt size={20} weight="semibold" numberOfLines={1}>
              @{profile.username}
            </Txt>
            {profile.instagram ? <InstagramChip handle={profile.instagram} /> : null}
            <Pressable onPress={() => setEditing(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
              <Txt size={14} weight="medium" style={{ textDecorationLine: 'underline' }}>
                {t.profile.edit}
              </Txt>
            </Pressable>
          </View>
        </View>

        {/* Incoming requests */}
        {friends.incoming.length > 0 && (
          <Section title={t.profile.requests} accent>
            {friends.incoming.map((f) => (
              <PersonRow key={f.other.id} p={f.other}>
                <SmallButton primary label={t.profile.accept} onPress={() => friends.accept(f.other.id).catch((e) => console.error('accept failed', e))} />
                <SmallButton label={t.profile.decline} onPress={() => friends.remove(f.other.id).catch((e) => console.error('decline failed', e))} />
              </PersonRow>
            ))}
          </Section>
        )}

        {/* My year */}
        <Section title={t.profile.calendar}>
          <YearCalendar />
        </Section>

        {/* Weekly comparison */}
        <Section title={t.profile.thisWeek}>
          <WeekTable rows={rows} />
        </Section>

        {/* Friends */}
        <Section title={`${t.profile.friends}${friends.friends.length ? ` · ${friends.friends.length}` : ''}`}>
          {friends.loading ? (
            <ActivityIndicator color={th.a(O.muted)} />
          ) : friends.friends.length ? (
            friends.friends.map((f) => (
              <Pressable key={f.other.id} onPress={() => setOpen(f.other)} accessibilityRole="button">
                <PersonRow p={f.other}>
                  <Txt size={13} opacity={O.faint} num>
                    {(() => {
                      const s = weekStats(week[f.other.id], from, to);
                      return s.steps != null ? `${fmtInt(s.steps)} ${t.units.steps}` : '';
                    })()}
                  </Txt>
                </PersonRow>
              </Pressable>
            ))
          ) : (
            <Txt size={14} opacity={O.muted}>
              {t.profile.noFriends}
            </Txt>
          )}
          {friends.error && (
            <Txt size={13} color={th.red} selectable>
              {friends.error.message}
            </Txt>
          )}
        </Section>

        {/* My logs */}
        <Section title={t.logs.yours}>
          <UserLog userId={account.userId} me={account.userId} reloadKey={logKey} />
        </Section>
      </ScrollView>

      <AddFriendSheet visible={adding} onClose={() => setAdding(false)} />
      <FriendSheet person={open} onClose={() => setOpen(null)} />
      <Sheet visible={editing} onClose={() => setEditing(false)} title={t.profile.edit} tall scroll={false}>
        {editing && (
          <Onboarding
            editing
            userId={account.userId}
            profile={profile}
            done={(p) => {
              account.setProfile(p);
              setEditing(false);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function Section({ title, accent, children }: { title: string; accent?: boolean; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {accent && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: th.yellow }} />}
        <Txt size={13} weight="medium" opacity={O.muted} accessibilityRole="header">
          {title}
        </Txt>
      </View>
      {children}
    </View>
  );
}

function PersonRow({ p, onPress, children }: { p: PublicProfile; onPress?: () => void; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}
      >
        <Avatar path={p.avatarPath} name={p.username} size={40} />
        <Txt size={15} weight="medium" style={{ flex: 1 }} numberOfLines={1}>
          @{p.username ?? '?'}
        </Txt>
      </Pressable>
      {children}
    </View>
  );
}

/** Add / cancel / accept / "Friend", depending on where the two of you stand. */
function RelationButton({ id, onError }: { id: string; onError: (msg: string) => void }) {
  const friends = useFriends()!;
  const r = friends.list.find((f) => f.other.id === id)?.relation;
  const run = (p: Promise<void>) =>
    p.catch((e) => {
      console.error('friend action failed', e);
      onError(`${t.profile.failed} ${(e as Error).message}`);
    });
  return r === 'friend' ? (
    <Txt size={13} opacity={O.faint}>
      {t.profile.isFriend}
    </Txt>
  ) : r === 'outgoing' ? (
    <SmallButton label={t.profile.cancelRequest} onPress={() => run(friends.remove(id))} />
  ) : r === 'incoming' ? (
    <SmallButton primary label={t.profile.accept} onPress={() => run(friends.accept(id))} />
  ) : (
    <SmallButton primary label={t.profile.add} onPress={() => run(friends.add(id))} />
  );
}

/** Steps, weight change, average kcal and workout days for everyone, best steps first. */
function WeekTable({ rows }: { rows: { p: PublicProfile; me: boolean; s: WeekStats }[] }) {
  const th = useTheme();
  const { goals } = useStore().settings;
  const cols = t.profile.weekCols;
  // Narrow number columns so the name keeps most of the row.
  const widths = [54, 44, 50, 50];
  const cell = (i: number) => ({ width: widths[i], textAlign: 'right' as const });
  return (
    <View style={{ borderWidth: 1, borderColor: th.a(O.line), borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flex: 1 }} />
        {[cols.steps, cols.weight, cols.kcal, cols.workouts].map((c, ci) => (
          <Txt key={c} size={10} opacity={O.faint} style={cell(ci)} numberOfLines={2}>
            {c}
          </Txt>
        ))}
      </View>
      {rows.map(({ p, me, s }, i) => {
        const name = me ? t.profile.you : `@${p.username ?? '?'}`;
        const w = s.weightChange;
        return (
          <View
            key={p.id}
            accessible
            accessibilityLabel={`${i + 1}. ${name}: ${s.steps != null ? `${s.steps} ${t.units.steps}` : '—'}, ${cols.weight} ${w != null ? fmtDelta(w) : '—'}, ${cols.kcal} ${s.avgKcal ?? '—'}, ${cols.workouts} ${s.workouts}`}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: th.a(O.ghost) }}
          >
            <Txt size={13} opacity={O.faint} num style={{ width: 16 }}>
              {i + 1}
            </Txt>
            <Txt size={14} weight={me ? 'semibold' : 'regular'} style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
              {name}
            </Txt>
            <Txt size={13} num style={cell(0)} color={s.steps != null && s.steps / s.stepDays < goals.stepsMin ? th.red : undefined}>
              {s.steps != null ? fmtInt(s.steps) : '—'}
            </Txt>
            <Txt size={13} num style={cell(1)} color={w == null || w === 0 ? undefined : w < 0 ? th.green : th.red}>
              {w != null ? fmtDelta(w) : '—'}
            </Txt>
            <Txt size={13} num style={cell(2)} color={s.avgKcal == null ? undefined : s.avgKcal > goals.kcalMax ? th.red : th.green}>
              {s.avgKcal != null ? fmtInt(s.avgKcal) : '—'}
            </Txt>
            <Txt size={13} num style={cell(3)}>
              {s.workouts}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

function AddFriendSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const friends = useFriends()!;
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);
  const [people, setPeople] = useState<(PublicProfile & { createdAt: string })[] | null>(null);
  const [more, setMore] = useState(false);
  const [peek, setPeek] = useState<PublicProfile | null>(null);

  useEffect(() => {
    if (!visible) {
      setQ('');
      setResults(null);
      setPeople(null);
      return;
    }
    listUsers(friends.me)
      .then((r) => {
        setPeople(r);
        setMore(r.length === 30);
      })
      .catch((e) => {
        console.error('listUsers failed', e);
        setErr(t.profile.failed);
      });
  }, [visible, friends.me]);

  const loadMore = () => {
    const last = people?.at(-1);
    if (!last) return;
    listUsers(friends.me, last.createdAt)
      .then((r) => {
        setPeople((p) => [...(p ?? []), ...r]);
        setMore(r.length === 30);
      })
      .catch((e) => {
        console.error('listUsers failed', e);
        setErr(t.profile.failed);
      });
  };

  useEffect(() => {
    const n = ++seq.current;
    if (q.replace(/^@/, '').trim().length < 2) {
      setResults(null);
      return;
    }
    const id = setTimeout(async () => {
      try {
        const r = await searchUsers(q, friends.me);
        if (n === seq.current) setResults(r);
      } catch (e) {
        console.error('searchUsers failed', e);
        if (n === seq.current) setErr(t.profile.failed);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [q, friends.me]);

  const personRow = (p: PublicProfile) => (
    <PersonRow key={p.id} p={p} onPress={() => setPeek(p)}>
      <RelationButton id={p.id} onError={setErr} />
    </PersonRow>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t.profile.addFriend} tall>
      <TextInput
        value={q}
        onChangeText={setQ}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t.profile.searchPlaceholder}
        placeholderTextColor={th.a(O.faint)}
        accessibilityLabel={t.profile.searchPlaceholder}
        selectionColor={th.fg}
        style={{ fontFamily: FONTS.regular, fontSize: 17, color: th.fg, borderBottomWidth: 1, borderBottomColor: th.a(O.line), paddingVertical: 10, minHeight: 48 }}
      />
      {err && (
        <Txt size={13} color={th.red} selectable>
          {err}
        </Txt>
      )}
      {results !== null ? (
        results.length === 0 ? (
          <Txt size={14} opacity={O.muted}>
            {t.profile.noResults}
          </Txt>
        ) : (
          <View>{results.map(personRow)}</View>
        )
      ) : (
        <Section title={t.profile.everyone}>
          {people === null ? (
            <ActivityIndicator color={th.fg} style={{ marginTop: 8 }} />
          ) : people.length === 0 ? (
            <Txt size={14} opacity={O.muted}>
              {t.profile.noResults}
            </Txt>
          ) : (
            <>
              {people.map(personRow)}
              {more && <SmallButton label={t.profile.loadMore} onPress={loadMore} />}
            </>
          )}
        </Section>
      )}
      {friends.outgoing.length > 0 && (
        <Section title={t.profile.sent}>
          {friends.outgoing.map((f) => (
            <PersonRow key={f.other.id} p={f.other} onPress={() => setPeek(f.other)}>
              <RelationButton id={f.other.id} onError={setErr} />
            </PersonRow>
          ))}
        </Section>
      )}
      <FriendSheet person={peek} onClose={() => setPeek(null)} />
    </Sheet>
  );
}

function FriendSheet({ person, onClose }: { person: PublicProfile | null; onClose: () => void }) {
  const th = useTheme();
  const friends = useFriends()!;
  const me = useAccount()?.userId;
  const [entries, setEntries] = useState<Record<DayKey, DayEntry> | null>(null);
  const [latest, setLatest] = useState<{ date: DayKey; kg: number } | null>(null);
  const [selected, setSelected] = useState<DayKey | null>(null);
  const [armed, setArmed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const today = todayKey();
  const year = Number(today.slice(0, 4));
  const { from, to } = weekRange(today);
  // Anyone can open a profile from search; weight, steps and logs only load for friends.
  const isFriend = !!person && friends.list.some((f) => f.other.id === person.id && f.relation === 'friend');

  useEffect(() => {
    setEntries(null);
    setLatest(null);
    setSelected(null);
    setArmed(false);
    setErr(null);
    if (!person || !isFriend) return;
    let cancelled = false;
    Promise.all([fetchEntries([person.id], `${year}-01-01`, `${year}-12-31`), fetchLatestWeight(person.id)]).then(
      ([byUser, w]) => {
        if (cancelled) return;
        setEntries(byUser[person.id] ?? {});
        setLatest(w);
      },
      (e) => {
        console.error('friend profile load failed', e);
        if (!cancelled) setEntries({});
      },
    );
    return () => {
      cancelled = true;
    };
  }, [person, year, isFriend]);

  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  const s = weekStats(entries ?? {}, from, to);
  const day = selected && entries ? entries[selected] : undefined;

  return (
    <Sheet visible={!!person} onClose={onClose} title={person ? `@${person.username ?? '?'}` : ''} tall>
      {person && !isFriend && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Avatar path={person.avatarPath} name={person.username} size={64} />
            <Txt size={20} weight="medium" style={{ flex: 1 }} numberOfLines={1}>
              @{person.username ?? '?'}
            </Txt>
          </View>
          <View style={{ alignSelf: 'flex-start' }}>
            <RelationButton id={person.id} onError={setErr} />
          </View>
          {err && (
            <Txt size={13} color={th.red} selectable>
              {err}
            </Txt>
          )}
          <Txt size={14} opacity={O.muted}>
            {t.profile.locked}
          </Txt>
        </>
      )}
      {person && isFriend && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Avatar path={person.avatarPath} name={person.username} size={64} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={13} opacity={O.faint}>
                {t.profile.currentWeight}
              </Txt>
              <Txt size={28} weight="light" num>
                {latest ? kg(latest.kg) : '—'}
              </Txt>
            </View>
          </View>
          {person.instagram ? <InstagramChip handle={person.instagram} /> : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label={t.profile.weekCols.steps} value={s.steps != null ? fmtInt(s.steps) : '—'} />
            <Stat label={t.profile.weekCols.weight} value={s.weightChange != null ? fmtDelta(s.weightChange) : '—'} />
            <Stat label={t.profile.weekCols.kcal} value={s.avgKcal != null ? fmtInt(s.avgKcal) : '—'} />
            <Stat label={t.profile.weekCols.workouts} value={String(s.workouts)} />
          </View>

          <View style={{ marginHorizontal: -24 }}>
            {entries ? (
              <YearGrid year={year} entries={entries} today={today} selected={selected} onSelect={(k) => setSelected((c) => (c === k ? null : k))} />
            ) : (
              <ActivityIndicator color={th.a(O.muted)} />
            )}
          </View>
          {selected && (
            <Txt size={14} opacity={O.muted}>
              {day
                ? [
                    day.weightKg != null ? kg(day.weightKg) : null,
                    day.kcal != null ? `${fmtInt(day.kcal)} ${t.units.kcal}` : null,
                    day.steps != null ? `${fmtInt(day.steps)} ${t.units.steps}` : null,
                    day.sport === 'weights' ? t.today.sportWeights : day.sport === 'other' ? day.sportName || t.today.sportOther : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || t.calendar.noData
                : t.calendar.noData}
            </Txt>
          )}

          <View style={{ gap: 4 }}>
            <Txt size={13} weight="medium" opacity={O.muted} accessibilityRole="header">
              {t.logs.title}
            </Txt>
            <UserLog userId={person.id} me={me} />
          </View>

          <Pressable
            onPress={() => {
              if (!armed) return setArmed(true);
              friends
                .remove(person.id)
                .then(onClose)
                .catch((e) => console.error('remove friend failed', e));
            }}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 8 }}
          >
            <Txt size={14} weight={armed ? 'semibold' : 'regular'} color={armed ? th.red : th.a(O.muted)}>
              {armed ? t.profile.confirmRemove : t.profile.removeFriend}
            </Txt>
          </Pressable>
        </>
      )}
    </Sheet>
  );
}

/** Handle with the Instagram glyph on its right; opens the profile. */
function InstagramChip({ handle }: { handle: string }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={() => openInstagram(handle)}
      accessibilityRole="link"
      accessibilityLabel={t.profile.openInstagram(handle)}
      hitSlop={8}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 }}
    >
      <Txt size={14} opacity={O.muted}>
        {handle}
      </Txt>
      <IconInstagram size={18} color={th.a(O.muted)} />
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const th = useTheme();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: th.a(O.line), borderRadius: 12, padding: 10, gap: 2 }}>
      <Txt size={11} opacity={O.faint} numberOfLines={1}>
        {label}
      </Txt>
      <Txt size={15} weight="medium" num numberOfLines={1}>
        {value}
      </Txt>
    </View>
  );
}

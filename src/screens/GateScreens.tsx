import React, { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Logo } from '../brand/Logo';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Txt, FONTS } from '../ui/Txt';
import { useTheme, O } from '../ui/theme';
import { AuthError, signInWith, signInWithPassword, signUpWithPassword, type Provider } from '../lib/auth';
import { Segmented } from '../ui/Segmented';
import { AUTH_PROVIDERS, CONSENT_VERSION, LEGAL } from '../config';
import { IconCheck } from '../ui/Icons';
import type { GateState } from '../data/account';
import { avatarUrl, INSTAGRAM_RE, saveConsent, saveMyProfile, uploadAvatar, USERNAME_RE, UsernameTakenError, type Profile } from '../data/profile';
import { LANG, t } from '../i18n';

export function GateView({ state }: { state: GateState }) {
  switch (state.kind) {
    case 'loading':
      return <Loading />;
    case 'signedOut':
      return <SignIn />;
    case 'error':
      return <ErrorView error={state.error} retry={state.retry} />;
    case 'consent':
      return <Consent userId={state.userId} profile={state.profile} done={state.done} decline={state.decline} />;
    case 'onboarding':
      return <Onboarding userId={state.userId} profile={state.profile} done={state.done} />;
    default:
      return null;
  }
}

function Loading() {
  const th = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={th.a(O.muted)} accessibilityLabel={t.auth.loading} />
    </View>
  );
}

function ErrorView({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <View style={{ flex: 1, padding: 32, justifyContent: 'center', gap: 16 }}>
      <Txt size={17} weight="medium">
        {t.auth.offline}
      </Txt>
      <Txt size={13} opacity={O.muted} selectable>
        {error.message}
      </Txt>
      <Button label={t.auth.retry} onPress={retry} />
    </View>
  );
}

function SignIn() {
  const th = useTheme();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const go = async (p: Provider) => {
    setErr(null);
    setBusy(p);
    try {
      await signInWith(p);
    } catch (e) {
      console.error('signIn failed', e);
      setErr(`${t.auth.failed} ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, paddingHorizontal: 28, justifyContent: 'space-between', paddingBottom: 24 }}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
        <Logo size={44} />
        <Txt size={17} opacity={O.muted} style={{ maxWidth: 300 }}>
          {t.auth.tagline}
        </Txt>
      </View>
      <View style={{ gap: 12 }}>
        {AUTH_PROVIDERS.google && <Button primary label={t.auth.google} busy={busy === 'google'} disabled={!!busy} onPress={() => go('google')} />}
        {AUTH_PROVIDERS.apple && <Button label={t.auth.apple} busy={busy === 'apple'} disabled={!!busy} onPress={() => go('apple')} />}
        {err && (
          <Txt size={13} color={th.red} selectable>
            {err}
          </Txt>
        )}
        <PasswordSignIn />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Username + password, behind a quiet link so Google stays the main way in. */
function PasswordSignIn() {
  const th = useTheme();
  const [open, setOpen] = useState(!!process.env.EXPO_PUBLIC_DEV_EMAIL);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState(process.env.EXPO_PUBLIC_DEV_EMAIL ?? '');
  const [password, setPassword] = useState(process.env.EXPO_PUBLIC_DEV_PASSWORD ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = { fontFamily: FONTS.regular, fontSize: 15, color: th.fg, borderBottomWidth: 1, borderBottomColor: th.a(O.line), paddingVertical: 8, minHeight: 44 } as const;

  if (!open)
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt size={14} opacity={O.muted}>
          {t.auth.withUsername}
        </Txt>
      </Pressable>
    );

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (mode === 'up') await signUpWithPassword(name, password);
      else await signInWithPassword(name, password);
    } catch (e) {
      if (e instanceof AuthError) setErr(t.auth[e.code]);
      else {
        console.error('password sign-in failed', e);
        setErr(`${t.auth.failed} ${(e as Error).message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Segmented
        options={[
          { value: 'in', label: t.auth.signIn },
          { value: 'up', label: t.auth.signUp },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setErr(null);
        }}
      />
      <TextInput
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={mode === 'up' ? 'username-new' : 'username'}
        textContentType="username"
        placeholder={t.auth.username}
        placeholderTextColor={th.a(O.faint)}
        style={input}
        accessibilityLabel={t.auth.username}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
        textContentType={mode === 'up' ? 'newPassword' : 'password'}
        placeholder={t.auth.password}
        placeholderTextColor={th.a(O.faint)}
        style={input}
        accessibilityLabel={t.auth.password}
        onSubmitEditing={submit}
      />
      {mode === 'up' && (
        <Txt size={12} opacity={O.muted}>
          {t.auth.passwordHint}
        </Txt>
      )}
      <Button label={mode === 'up' ? t.auth.signUp : t.auth.signIn} busy={busy} disabled={busy || !name.trim() || !password} onPress={submit} />
      {err && (
        <Txt size={13} color={th.red} selectable>
          {err}
        </Txt>
      )}
    </View>
  );
}

const pad2 = (s: string) => (s.length === 1 ? `0${s}` : s);

const MIN_AGE = 13;

function Check({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: checked ? th.fg : th.a(O.faint),
          backgroundColor: checked ? th.fg : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <IconCheck size={14} color={th.bg} />}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

function Consent({ userId, profile, done, decline }: { userId: string; profile: Profile; done: (p: Profile) => void; decline: () => Promise<void> }) {
  const th = useTheme();
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async (kind: 'accept' | 'decline') => {
    setErr(null);
    setBusy(kind);
    try {
      if (kind === 'accept') {
        await saveConsent(userId, CONSENT_VERSION);
        done({ ...profile, consentVersion: CONSENT_VERSION });
      } else {
        await decline();
      }
    } catch (e) {
      console.error(`consent ${kind} failed`, e);
      setErr(`${t.consent.failed} ${(e as Error).message}`);
      setBusy(null);
    }
  };

  const link = (label: string, url: string) => (
    <Txt
      size={14}
      weight="medium"
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch((e) => console.error('open link failed', e))}
      style={{ textDecorationLine: 'underline' }}
    >
      {label}
    </Txt>
  );

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', opacity: O.ghost }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Logo size={64} />
      </View>
      <View
        accessibilityViewIsModal
        style={{ maxHeight: '92%', backgroundColor: th.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: th.a(O.line) }}
      >
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }}>
          <Txt size={22} weight="medium" accessibilityRole="header">
            {t.consent.title}
          </Txt>
          <View style={{ gap: 10 }}>
            {t.consent.points.map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: th.a(O.muted), marginTop: 8 }} />
                <Txt size={14} opacity={O.muted} style={{ flex: 1 }} selectable>
                  {line}
                </Txt>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {link(t.consent.terms, LEGAL[LANG].terms)}
            {link(t.consent.privacy, LEGAL[LANG].privacy)}
          </View>
          <View style={{ gap: 6 }}>
            <Check checked={terms} onToggle={() => setTerms((v) => !v)}>
              <Txt size={14}>{t.consent.acceptTerms}</Txt>
            </Check>
            <Check checked={health} onToggle={() => setHealth((v) => !v)}>
              <Txt size={14}>{t.consent.healthConsent}</Txt>
            </Check>
          </View>
          <View style={{ gap: 10 }}>
            <Button primary label={t.consent.accept} busy={busy === 'accept'} disabled={!terms || !health || !!busy} onPress={() => run('accept')} />
            <Button label={t.consent.decline} busy={busy === 'decline'} disabled={!!busy} onPress={() => run('decline')} />
            {err && (
              <Txt size={13} color={th.red} selectable>
                {err}
              </Txt>
            )}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const oldEnough = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y + MIN_AGE, m - 1, d) <= new Date();
};

/** Returns YYYY-MM-DD for a real date between 1900 and today, else null. */
function validBirthDate(d: string, m: string, y: string): string | null {
  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  if (!day || !month || y.length !== 4) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  if (year < 1900 || dt > new Date()) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** First-run profile setup; with `editing` it is the Edit profile form. */
export function Onboarding({ userId, profile, done, editing }: { userId: string; profile: Profile; done: (p: Profile) => void; editing?: boolean }) {
  const th = useTheme();
  const [photo, setPhoto] = useState<string | null>(null);
  // A freshly picked photo waits here until the user confirms it.
  const [candidate, setCandidate] = useState<string | null>(null);
  const [username, setUsername] = useState(profile.username ?? '');
  const [instagram, setInstagram] = useState(profile.instagram ?? '');
  const [bd, setBd] = useState(() => {
    const [y, m, d] = (profile.birthDate ?? '--').split('-');
    return { d: d ?? '', m: m ?? '', y: y ?? '' };
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const date = validBirthDate(bd.d, bd.m, bd.y);
  const tooYoung = !!date && !oldEnough(date);
  const birth = tooYoung ? null : date;
  const userOk = USERNAME_RE.test(username);
  const igOk = !instagram || INSTAGRAM_RE.test(instagram);
  const shownPhoto = photo ?? avatarUrl(profile.avatarPath);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (!res.canceled && res.assets[0]) setCandidate(res.assets[0].uri);
  };

  const submit = async () => {
    if (!userOk || !birth || !igOk) return;
    setErr(null);
    setBusy(true);
    try {
      let avatarPath = profile.avatarPath;
      if (photo) avatarPath = await uploadAvatar(userId, photo, profile.avatarPath);
      const ig = instagram || null;
      await saveMyProfile(userId, { username, birthDate: birth, avatarPath, instagram: ig });
      done({ ...profile, username, birthDate: birth, avatarPath, instagram: ig });
    } catch (e) {
      console.error('onboarding save failed', e);
      setErr(e instanceof UsernameTakenError ? t.onboarding.usernameTaken : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const input = {
    fontFamily: FONTS.regular,
    fontSize: 18,
    color: th.fg,
    borderBottomWidth: 1,
    borderBottomColor: th.a(O.line),
    paddingVertical: 10,
    minHeight: 48,
  } as const;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: editing ? 0 : 28, paddingBottom: 28, gap: 28 }}>
        {!editing && <View style={{ gap: 6, marginTop: 24 }}>
          <Txt size={28} weight="medium" accessibilityRole="header">
            {t.onboarding.title}
          </Txt>
          <Txt size={15} opacity={O.muted}>
            {t.onboarding.subtitle}
          </Txt>
        </View>}

        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={shownPhoto ? t.onboarding.changePhoto : t.onboarding.photo} style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, borderWidth: 1, borderColor: th.a(O.line), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {shownPhoto ? <Image source={{ uri: shownPhoto }} style={{ width: 88, height: 88 }} /> : <Txt size={28} weight="light" opacity={O.faint}>+</Txt>}
          </View>
          <Txt size={15} weight="medium">
            {shownPhoto ? t.onboarding.changePhoto : t.onboarding.photo}
          </Txt>
        </Pressable>

        <Sheet visible={!!candidate} onClose={() => setCandidate(null)} title={t.onboarding.newPhoto}>
          <View style={{ alignItems: 'center', gap: 20, paddingVertical: 8 }}>
            {candidate && <Image source={{ uri: candidate }} style={{ width: 200, height: 200, borderRadius: 100, borderWidth: 1, borderColor: th.a(O.line) }} accessibilityIgnoresInvertColors />}
            <View style={{ alignSelf: 'stretch', gap: 10 }}>
              <Button
                primary
                label={t.onboarding.usePhoto}
                onPress={() => {
                  setPhoto(candidate);
                  setCandidate(null);
                }}
              />
              <Pressable onPress={pick} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Txt size={15} opacity={O.muted}>
                  {t.onboarding.pickAnother}
                </Txt>
              </Pressable>
            </View>
          </View>
        </Sheet>

        <View style={{ gap: 4 }}>
          <Txt size={13} weight="medium" opacity={O.muted}>
            {t.onboarding.username}
          </Txt>
          <TextInput
            value={username}
            onChangeText={(s) => setUsername(s.replace(/[^A-Za-z0-9_.]/g, '').slice(0, 20))}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="username"
            placeholderTextColor={th.a(O.faint)}
            accessibilityLabel={t.onboarding.username}
            selectionColor={th.fg}
            style={input}
          />
          <Txt size={12} opacity={O.faint}>
            {t.onboarding.usernameHint}
          </Txt>
        </View>

        <View style={{ gap: 4 }}>
          <Txt size={13} weight="medium" opacity={O.muted}>
            {t.profile.instagram}
          </Txt>
          <TextInput
            value={instagram}
            onChangeText={(s) => setInstagram(s.replace(/^@/, '').replace(/\s/g, '').slice(0, 30))}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="@"
            placeholderTextColor={th.a(O.faint)}
            accessibilityLabel={t.profile.instagram}
            selectionColor={th.fg}
            style={input}
          />
          <Txt size={12} color={igOk ? undefined : th.red} opacity={igOk ? O.faint : 1}>
            {igOk ? t.profile.instagramHint : t.profile.instagramInvalid}
          </Txt>
        </View>

        <View style={{ gap: 4 }}>
          <Txt size={13} weight="medium" opacity={O.muted}>
            {t.onboarding.birthDate}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {(['d', 'm', 'y'] as const).map((k) => (
              <TextInput
                key={k}
                value={bd[k]}
                onChangeText={(s) => setBd((b) => ({ ...b, [k]: s.replace(/[^0-9]/g, '').slice(0, k === 'y' ? 4 : 2) }))}
                keyboardType="number-pad"
                inputMode="numeric"
                placeholder={k === 'd' ? t.onboarding.day : k === 'm' ? t.onboarding.month : t.onboarding.year}
                placeholderTextColor={th.a(O.faint)}
                accessibilityLabel={`${t.onboarding.birthDate} ${k === 'd' ? t.onboarding.day : k === 'm' ? t.onboarding.month : t.onboarding.year}`}
                selectionColor={th.fg}
                style={[input, { width: k === 'y' ? 96 : 64, minWidth: 0, fontVariant: ['tabular-nums'] }]}
              />
            ))}
          </View>
          <Txt size={12} color={bd.y.length === 4 && !birth ? th.red : undefined} opacity={bd.y.length === 4 && !birth ? 1 : O.faint}>
            {tooYoung ? t.onboarding.tooYoung : bd.y.length === 4 && !birth ? t.onboarding.invalidDate : t.onboarding.birthHint}
          </Txt>
        </View>

        <View style={{ gap: 12 }}>
          <Button primary label={editing ? t.profile.save : t.onboarding.continue} busy={busy} disabled={!userOk || !birth || !igOk} onPress={submit} />
          {err && (
            <Txt size={13} color={th.red} selectable>
              {err}
            </Txt>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

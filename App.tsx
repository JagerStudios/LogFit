import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, View, type ScrollViewInstance, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
// Import weights one by one so the other Inter files aren't bundled.
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DataProvider, useStore } from './src/data/store';
import { loadAll } from './src/data/storage';
import type { LogData, Settings } from './src/data/types';
import { isComplete } from './src/data/types';
import { ThemeProvider, useResolvedDark, DARK, LIGHT } from './src/ui/theme';
import { NavCtx, TABS, type TabKey } from './src/ui/nav';
import { TabBar } from './src/ui/TabBar';
import { SettingsSheet } from './src/ui/SettingsSheet';
import { dur, DUR } from './src/ui/motion';
import { TodayScreen } from './src/screens/TodayScreen';
import { WalkScreen } from './src/screens/WalkScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { LogsScreen } from './src/screens/LogsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { FriendsProvider, useFriends } from './src/data/friends';
import { StepsProvider } from './src/data/steps';
import { onReminderTap, rescheduleReminders, weeklyKey } from './src/lib/notify';
import { todayKey } from './src/lib/date';
import { Txt } from './src/ui/Txt';
import { AccountGate, type GateState } from './src/data/account';
import { GateView } from './src/screens/GateScreens';

let splashHidden = false;
const hideSplash = () => {
  splashHidden = true;
  SplashScreen.hideAsync().catch(() => {});
};

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const [boot, setBoot] = useState<{ data: LogData; settings: Settings } | null>(null);
  const [bootError, setBootError] = useState<Error | null>(null);

  useEffect(() => {
    // Never fall back to empty data on a read error: the next save would overwrite the user's log.
    loadAll().then(setBoot, (e) => {
      console.error('Failed to load LogFit data', e);
      setBootError(e);
    });
  }, []);

  if (bootError || fontError) {
    SplashScreen.hideAsync().catch(() => {});
    const err = bootError ?? fontError!;
    return (
      <View style={{ flex: 1, padding: 32, justifyContent: 'center' }}>
        <Txt>LogFit could not start.</Txt>
        <Txt size={12} opacity={0.6}>
          {String(err?.stack ?? err)}
        </Txt>
      </View>
    );
  }
  if (!fontsLoaded || !boot) return null; // splash stays up: no flash of the wrong theme

  return (
    <SafeAreaProvider>
      <DataProvider initialData={boot.data} initialSettings={boot.settings}>
        <AccountGate renderGate={(s) => <GateShell state={s} />}>
          <FriendsProvider>
            <StepsProvider>
              <Root />
            </StepsProvider>
          </FriendsProvider>
        </AccountGate>
      </DataProvider>
    </SafeAreaProvider>
  );
}

/** Sign-in / profile setup screens, themed like the app. */
function GateShell({ state }: { state: GateState }) {
  const { settings } = useStore();
  const dark = useResolvedDark(settings.theme);
  const th = dark ? DARK : LIGHT;
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(th.bg).catch(() => {});
  }, [th.bg]);
  // Keep the splash screen up while the stored session is read (a few ms).
  if (state.kind === 'loading' && !splashHidden) return null;
  return (
    <ThemeProvider dark={dark}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView style={{ flex: 1, backgroundColor: th.bg }} onLayout={hideSplash}>
        <GateView state={state} />
      </SafeAreaView>
    </ThemeProvider>
  );
}

const TODAY = TABS.indexOf('today');

function Root() {
  const { settings, updateSettings, data, requestFocus } = useStore();
  const dark = useResolvedDark(settings.theme);
  const th = dark ? DARK : LIGHT;
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const friends = useFriends();
  const [index, setIndex] = useState(TODAY);
  // Page a tab tap is scrolling to; scroll events don't move the highlight until it arrives.
  const target = useRef<number | null>(null);
  // Today renders at once; the rest on first visit (the map is heavy, so Walk waits too).
  const [mounted, setMounted] = useState<Record<TabKey, boolean>>({ logs: false, walk: false, today: true, profile: false, stats: false });
  const mount = useCallback((k: TabKey | undefined) => k && setMounted((m) => (m[k] ? m : { ...m, [k]: true })), []);
  const [swipeLocked, setSwipeLocked] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [, setDayTick] = useState(0);

  // Theme cross-fade: the old background fades out over the new theme (opacity only).
  const [fadeFrom, setFadeFrom] = useState<string | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const prevBg = useRef(th.bg);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(th.bg).catch(() => {});
    if (prevBg.current === th.bg) return;
    const from = prevBg.current;
    prevBg.current = th.bg;
    const d = dur(DUR.slow);
    if (!d) return;
    setFadeFrom(from);
    fade.setValue(1);
    Animated.timing(fade, { toValue: 0, duration: d, useNativeDriver: true }).start(() => setFadeFrom(null));
  }, [th.bg, fade]);

  const go = useCallback(
    (tab: TabKey) => {
      const i = TABS.indexOf(tab);
      mount(tab);
      setIndex(i);
      target.current = i;
      pager.current?.scrollTo({ x: i * width, animated: dur(1) > 0 });
    },
    [width, mount],
  );

  // Keep the pager on the right page after rotation / resize.
  useEffect(() => {
    pager.current?.scrollTo({ x: index * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    // Mount whichever pages are coming into view.
    mount(TABS[Math.floor(x / width)]);
    mount(TABS[Math.ceil(x / width)]);
    if (target.current !== null) {
      if (Math.abs(x - target.current * width) < 1) target.current = null;
      return;
    }
    const i = Math.round(x / width);
    if (i !== index && Math.abs(x - i * width) < width * 0.1) setIndex(i);
  };

  // Reminders: reschedule on launch, settings change, and when today's log becomes (in)complete.
  const today = todayKey();
  const completeToday = isComplete(data.entries[today]);
  const dataRef = useRef(data);
  dataRef.current = data;
  // The weekly summary's text is fixed at schedule time, so its numbers are a trigger too.
  const week = settings.weekly ? weeklyKey(data) : '';
  useEffect(() => {
    const id = setTimeout(() => {
      rescheduleReminders(settings, dataRef.current).catch((e) => console.error('rescheduleReminders failed', e));
    }, 1500);
    return () => clearTimeout(id);
  }, [settings.reminder.enabled, settings.reminder.hour, settings.reminder.minute, settings.notifAsked, settings.weekly, completeToday, today, week]);

  useEffect(
    () =>
      onReminderTap(() => {
        go('today');
        requestFocus();
      }),
    [go, requestFocus],
  );

  // Re-render on return to foreground so "today" rolls over at local midnight.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setDayTick((n) => n + 1));
    return () => sub.remove();
  }, []);

  const page = (k: TabKey) => {
    switch (k) {
      case 'logs':
        return <LogsScreen active={index === TABS.indexOf('logs')} />;
      case 'walk':
        return <WalkScreen active={index === TABS.indexOf('walk')} />;
      case 'today':
        return <TodayScreen dark={dark} onToggleTheme={() => updateSettings({ theme: dark ? 'light' : 'dark' })} />;
      case 'profile':
        return <ProfileScreen active={index === TABS.indexOf('profile')} />;
      case 'stats':
        return <StatsScreen />;
    }
  };

  const nav = useMemo(() => ({ go, lockSwipe: setSwipeLocked, openSettings: () => setSettingsOpen(true) }), [go]);

  return (
    <ThemeProvider dark={dark}>
      <NavCtx.Provider value={nav}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={{ flex: 1, backgroundColor: th.bg }}
          onLayout={hideSplash}
        >
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            scrollEnabled={!swipeLocked}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentOffset={{ x: width * TODAY, y: 0 }}
            onScroll={onScroll}
            onScrollBeginDrag={() => (target.current = null)}
            scrollEventThrottle={32}
            style={{ flex: 1 }}
            // Pages fill the pager's height so each screen's own scroller does the vertical scrolling.
            contentContainerStyle={{ height: '100%' }}
          >
            {TABS.map((k, i) => (
              <View key={k} style={{ width, height: '100%' }} accessibilityElementsHidden={index !== i} importantForAccessibility={index === i ? 'auto' : 'no-hide-descendants'}>
                {mounted[k] && page(k)}
              </View>
            ))}
          </ScrollView>
          <TabBar active={TABS[index]} onPress={go} badge={{ profile: !!friends?.incoming.length }} />
          {fadeFrom && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: fadeFrom, opacity: fade }} />}
        </SafeAreaView>
        <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
      </NavCtx.Provider>
    </ThemeProvider>
  );
}

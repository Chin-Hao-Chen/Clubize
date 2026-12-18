import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { JoinForm } from '@/components/onboarding/JoinForm';
import { Onboarding } from '@/components/onboarding/Onboarding';
import { Pending } from '@/components/onboarding/Pending';
import { PushManager } from '@/components/PushManager';
import { ErrorView, Loading } from '@/components/ui';
import { DataProvider, useDataActions, useDataState } from '@/data/DataProvider';
import { useClub } from '@/data/queries';
import { restoreLanguage } from '@/i18n'; // also initialises i18next
import { useLang } from '@/i18n/useLang';
import { SportProvider } from '@/sports/SportContext';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();

function AppStack() {
  const data = useDataState();
  const { refresh } = useDataActions();

  useEffect(() => {
    if (data.status !== 'loading') SplashScreen.hideAsync();
  }, [data.status]);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'welcome') return <Onboarding />;
  if (data.status === 'join') return <JoinForm clubs={data.clubs} rejected={data.rejected} />;
  if (data.status === 'pending') return <Pending club={data.club} />;
  if (data.status === 'error') return <ErrorView error={data.message} onRetry={refresh} />;

  return <ClubScope />;
}

/** Wording follows the club's main sport (team or group, game or competition). */
function ClubScope() {
  const club = useClub();
  if (club.isLoading) return <Loading />;
  return (
    <SportProvider sport={club.data?.sports[0] ?? 'baseball'}>
      <ClubStack />
    </SportProvider>
  );
}

function ClubStack() {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <>
      <StatusBar style="light" />
      <PushManager />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: colors.onNavy,
          headerTitleStyle: { fontWeight: '700' },
          headerBackTitle: t('common.back'),
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="news/index" options={{ title: t('news.title') }} />
        <Stack.Screen name="news/[id]" options={{ title: t('news.title') }} />
        <Stack.Screen name="team/[id]" options={{ title: '' }} />
        <Stack.Screen name="team/manage" options={{ title: t('teamAdmin.manageTitle') }} />
        <Stack.Screen name="team/edit" options={{ title: t('teamAdmin.editTitle') }} />
        <Stack.Screen name="player/[id]" options={{ title: t('player.title') }} />
        <Stack.Screen name="player/edit" options={{ title: t('playerEdit.title') }} />
        <Stack.Screen name="event/[id]" options={{ title: t('event.title') }} />
        <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
        <Stack.Screen name="event/edit" options={{ title: t('editor.eventTitle') }} />
        <Stack.Screen name="news/edit" options={{ title: t('editor.postTitle') }} />
        <Stack.Screen name="approvals" options={{ title: t('approvals.title') }} />
        <Stack.Screen name="members/index" options={{ title: t('members.title') }} />
        <Stack.Screen name="members/[id]" options={{ title: t('members.title') }} />
        <Stack.Screen name="join" options={{ title: t('join.title') }} />
        <Stack.Screen name="add-child" options={{ title: t('addChild.title') }} />
        <Stack.Screen name="privacy" options={{ title: t('privacy.title') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    restoreLanguage().catch(() => undefined).finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <ThemeProvider>
      <DataProvider>
        <AppStack />
      </DataProvider>
    </ThemeProvider>
  );
}

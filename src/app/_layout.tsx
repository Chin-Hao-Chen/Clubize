import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SignIn } from '@/components/SignIn';
import { ErrorView, Loading, Screen, T } from '@/components/ui';
import { DataProvider, useDataState } from '@/data/DataProvider';
import { restoreLanguage } from '@/i18n'; // also initialises i18next
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();

function AppStack() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const data = useDataState();

  useEffect(() => {
    if (data.status !== 'loading') SplashScreen.hideAsync();
  }, [data.status]);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'signedOut') return <SignIn />;
  if (data.status === 'error') return <ErrorView error={data.message} />;
  if (data.status === 'noClub') {
    return (
      <Screen>
        <T>{t('auth.noClub')}</T>
      </Screen>
    );
  }

  return (
    <>
      <StatusBar style="light" />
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
        <Stack.Screen name="player/[id]" options={{ title: t('player.title') }} />
        <Stack.Screen name="event/[id]" options={{ title: t('event.title') }} />
        <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    restoreLanguage().finally(() => setReady(true));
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

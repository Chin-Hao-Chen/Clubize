import { router, Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DataProvider } from '@/data/DataProvider';
import { restoreLanguage } from '@/i18n'; // 也會初始化 i18next
import { useLang } from '@/i18n/useLang';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useRecovering } from '@/lib/auth-link';
import { ClubProvider, useClubs } from '@/lib/clubs';
import { rememberReturnTo, takeReturnTo } from '@/lib/return-to';
import { decideRoute } from '@/lib/route-guard';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    restoreLanguage()
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <ThemeProvider>
      <AuthProvider>
        <ClubProvider>
          <DataProvider>
            <AppStack />
          </DataProvider>
        </ClubProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const { session, ready, profile } = useAuth();
  const recovering = useRecovering();
  const clubs = useClubs();
  const pathname = usePathname();
  const params = useGlobalSearchParams();

  const loading = !ready || (!!session && !!profile && !clubs.ready);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // 依登入狀態、個人名稱、是否已有俱樂部，把人帶到該去的頁面。所有登入後的轉頁都在這裡做。
  useEffect(() => {
    if (loading) return;
    const d = decideRoute({ signedIn: !!session, hasProfile: !!profile, hasClubs: clubs.clubs.length > 0, pathname, recovering });
    if (d.kind === 'signIn') {
      const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))).toString();
      rememberReturnTo(query ? `${pathname}?${query}` : pathname).then(() => router.replace('/sign-in'));
    } else if (d.kind === 'go') {
      router.replace(d.to as never);
    } else if (d.kind === 'returnTo') {
      takeReturnTo().then((path) => router.replace(path as never));
    }
  }, [loading, session, profile, clubs.clubs.length, pathname, params, recovering]);

  const bare = { headerShown: false, gestureEnabled: false } as const;
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.header },
          headerTintColor: colors.onHeader,
          headerTitleStyle: { fontWeight: '700' },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        <Stack.Screen name="set-password" options={bare} />
        <Stack.Screen name="profile-name" options={bare} />
        <Stack.Screen name="welcome" options={bare} />
        <Stack.Screen name="create-club" options={{ title: t2('createClub.title') }} />
        <Stack.Screen name="join" options={{ title: t2('join.title') }} />
        <Stack.Screen name="scan" options={{ title: t2('scan.title'), presentation: 'modal' }} />
        <Stack.Screen name="invite/[code]" options={{ title: t2('invite.title') }} />
        <Stack.Screen name="club-manage" options={{ title: t2('club.manage') }} />
        <Stack.Screen name="my-clubs" options={{ title: t2('me.myClubs') }} />
        <Stack.Screen name="account" options={{ title: t2('me.account') }} />
        <Stack.Screen name="change-email" options={{ title: t2('me.changeEmail') }} />
        <Stack.Screen name="change-password" options={{ title: t2('me.changePassword') }} />
        <Stack.Screen name="teams" options={{ title: t2('menu.teams') }} />
        <Stack.Screen name="players" options={{ title: t2('menu.players') }} />
        <Stack.Screen name="venues" options={{ title: t2('menu.venues') }} />
        <Stack.Screen name="venue-edit" options={{ title: t2('venues.edit') }} />
        <Stack.Screen name="links" options={{ title: t2('menu.links') }} />
        <Stack.Screen name="link-edit" options={{ title: t2('clubLinks.edit') }} />
        <Stack.Screen name="team/[id]" options={{ title: '' }} />
        <Stack.Screen name="player/[id]" options={{ title: t('player.title') }} />
        <Stack.Screen name="event/[id]" options={{ title: t('event.title') }} />
        <Stack.Screen name="game/[id]" options={{ title: t2('games.viewGame') }} />
        <Stack.Screen name="event/edit" options={{ title: t('editor.eventTitle') }} />
        <Stack.Screen name="news/index" options={{ title: t('news.title') }} />
        <Stack.Screen name="news/[id]" options={{ title: t('news.title') }} />
        <Stack.Screen name="news/edit" options={{ title: t('editor.postTitle') }} />
        <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
        <Stack.Screen name="members/index" options={{ title: t('members.title') }} />
        <Stack.Screen name="members/[id]" options={{ title: t('members.title') }} />
        <Stack.Screen name="requests" options={{ title: t('requests.title') }} />
        <Stack.Screen name="add-child" options={{ title: t('addChild.title') }} />
        <Stack.Screen name="privacy" options={{ title: t('privacy.title') }} />
      </Stack>
      {loading ? (
        // 讀取登入狀態或個人資料時蓋一層，不卸下頁面（卸下會讓登入流程中的轉頁失效）
        <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: colors.bg }]}>
          <ActivityIndicator color={colors.navy} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ overlay: { alignItems: 'center', justifyContent: 'center' } });

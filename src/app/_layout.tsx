import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useGlobalSearchParams, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { I18nProvider, useI18n } from '@/i18n';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useRecovering } from '@/lib/auth-link';
import { ClubProvider, useClubs } from '@/lib/clubs';
import { rememberReturnTo, takeReturnTo } from '@/lib/return-to';
import { decideRoute } from '@/lib/route-guard';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ClubProvider>
          <AppStack />
        </ClubProvider>
      </AuthProvider>
    </I18nProvider>
  );
}

function AppStack() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { t } = useI18n();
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
      const query = new URLSearchParams(
        Object.entries(params).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])),
      ).toString();
      rememberReturnTo(query ? `${pathname}?${query}` : pathname).then(() => router.replace('/sign-in'));
    } else if (d.kind === 'go') {
      router.replace(d.to as never);
    } else if (d.kind === 'returnTo') {
      takeReturnTo().then((path) => router.replace(path as never));
    }
  }, [loading, session, profile, clubs.clubs.length, pathname, params, recovering]);

  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          title: '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.brand,
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
        <Stack.Screen name="set-password" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="profile-name" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="create-club" options={{ title: t('createClub.title') }} />
        <Stack.Screen name="club-manage" options={{ title: t('club.manage') }} />
        <Stack.Screen name="join" options={{ title: t('join.title') }} />
        <Stack.Screen name="scan" options={{ title: t('scan.title'), presentation: 'modal' }} />
        <Stack.Screen name="invite/[code]" options={{ title: t('invite.title') }} />
        <Stack.Screen name="team/[id]" options={{ title: '' }} />
        <Stack.Screen name="player/[id]" options={{ title: '' }} />
        <Stack.Screen name="game/[id]" options={{ title: '' }} />
        <Stack.Screen name="event/[id]" options={{ title: '' }} />
        <Stack.Screen name="event/edit" options={{ title: '' }} />
        <Stack.Screen name="announcements" options={{ title: t('announce.title') }} />
        <Stack.Screen name="announcement/edit" options={{ title: '' }} />
        <Stack.Screen name="notifications" options={{ title: t('notify.title') }} />
        <Stack.Screen name="venues" options={{ title: t('venues.title') }} />
        <Stack.Screen name="venue-edit" options={{ title: '' }} />
        <Stack.Screen name="links" options={{ title: t('clubLinks.title') }} />
        <Stack.Screen name="link-edit" options={{ title: '' }} />
        <Stack.Screen name="change-password" options={{ title: t('me.changePassword') }} />
      </Stack>
      {loading ? (
        // 讀取登入狀態或個人資料時蓋一層，不卸下頁面（卸下會讓登入流程中的轉頁失效）
        <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : null}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center' },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { NotificationBell } from '@/components/domain';
import type { IconName } from '@/components/ui';
import { useClub, useMe } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { useTheme } from '@/theme/ThemeProvider';

const icon = (name: IconName, focusedName: IconName) =>
  function TabIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? focusedName : name} size={size} color={color as string} />;
  };

export default function TabLayout() {
  const { colors } = useTheme();
  const { t } = useLang();
  const club = useClub();
  const me = useMe();
  const signedIn = !!me.data && me.data.access !== 'guest';

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: colors.onNavy,
        headerTitleStyle: { fontWeight: '700' },
        headerTitleAlign: 'left',
        headerRight: () => (signedIn ? <NotificationBell /> : null),
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: t('tabs.home'), headerTitle: club.data?.name ?? '', tabBarIcon: icon('home-outline', 'home') }}
      />
      <Tabs.Screen name="teams" options={{ title: t('tabs.teams'), tabBarIcon: icon('people-outline', 'people') }} />
      <Tabs.Screen name="schedule" options={{ title: t('tabs.schedule'), tabBarIcon: icon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="shop" options={{ title: t('tabs.shop'), tabBarIcon: icon('bag-outline', 'bag') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me'), tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}

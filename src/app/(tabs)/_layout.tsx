import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClubHeaderTitle, HOME_HEADER_HEIGHT } from '@/components/club-mark';
import { NotificationBell } from '@/components/domain';
import { SideMenuButton } from '@/components/side-menu';
import { Loading, type IconName } from '@/components/ui';
import { useMaybeRepo } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { useClubs } from '@/lib/clubs';
import { useTheme } from '@/theme/ThemeProvider';

/** 目前分頁：黑色圖示＋上方黃色指示條（新版配色）。 */
function TabIcon({ name, color, focused, size, lamp }: { name: IconName; color: ColorValue; focused: boolean; size: number; lamp: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 24, height: 3, borderRadius: 2, marginBottom: 3, backgroundColor: focused ? lamp : 'transparent' }} />
      <Ionicons name={name} size={size} color={color as string} />
    </View>
  );
}

/** 首頁頂欄中間：目前俱樂部的 logo 或名稱。 */
function ClubTitle() {
  const { current } = useClubs();
  return <ClubHeaderTitle name={current?.name ?? ''} url={current?.logoUrl} />;
}

export default function TabLayout() {
  const { colors } = useTheme();
  const { t } = useLang();
  const insets = useSafeAreaInsets();
  const repo = useMaybeRepo();
  // 還沒選定俱樂部時（轉往歡迎頁的途中）不載入分頁
  if (!repo) return <Loading />;

  const icon = (name: IconName, focusedName: IconName) =>
    function Icon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
      return <TabIcon name={focused ? focusedName : name} color={color} focused={focused} size={size} lamp={colors.lamp} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.header },
        headerTintColor: colors.onHeader,
        headerTitleStyle: { fontWeight: '700' },
        headerTitleAlign: 'center',
        headerLeft: () => <SideMenuButton />,
        headerRight: () => <NotificationBell />,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          headerTitle: () => <ClubTitle />,
          headerStyle: { backgroundColor: colors.header, height: insets.top + HOME_HEADER_HEIGHT },
          tabBarIcon: icon('home-outline', 'home'),
        }}
      />
      <Tabs.Screen name="schedule" options={{ title: t('tabs.schedule'), tabBarIcon: icon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="games" options={{ title: t('tabs.games'), tabBarIcon: icon('baseball-outline', 'baseball') }} />
      <Tabs.Screen name="records" options={{ title: t('tabs.records'), tabBarIcon: icon('stats-chart-outline', 'stats-chart') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me'), tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}

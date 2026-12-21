import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Tabs } from 'expo-router/js-tabs';
import { Text, View, type ColorValue } from 'react-native';

import { NotificationBell } from '@/components/domain';
import { Loading, type IconName } from '@/components/ui';
import { useMaybeRepo } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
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

/** 頂欄中間：俱樂部 logo（沒有就用第一個字）與名稱。 */
function ClubTitle() {
  const { colors } = useTheme();
  const { current } = useClubs();
  const name = current?.name ?? '';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel={name}>
      {current?.logoUrl ? (
        <Image source={{ uri: current.logoUrl }} style={{ width: 30, height: 30, borderRadius: 6, backgroundColor: colors.card }} contentFit="contain" />
      ) : (
        <View style={{ width: 30, height: 30, borderRadius: 6, backgroundColor: colors.onHeader, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.header, fontWeight: '800' }}>{logoInitial(name)}</Text>
        </View>
      )}
      <Text style={{ color: colors.onHeader, fontWeight: '700', fontSize: 17 }} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  const { t } = useLang();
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
        headerRight: () => <NotificationBell />,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), headerTitle: () => <ClubTitle />, tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="teams" options={{ title: t('tabs.teams'), tabBarIcon: icon('people-outline', 'people') }} />
      <Tabs.Screen name="schedule" options={{ title: t('tabs.schedule'), tabBarIcon: icon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="games" options={{ title: t('tabs.games'), tabBarIcon: icon('baseball-outline', 'baseball') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me'), tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}

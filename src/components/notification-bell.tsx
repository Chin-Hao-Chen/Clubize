import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';
import { badgeText } from '@/lib/notification-text';
import { countUnread } from '@/lib/notifications';
import { useLoad } from '@/lib/use-load';

// 首頁右上角的鈴鐺：有未讀時顯示紅色數字，點開是通知頁。回到首頁時重新計算。
export function NotificationBell() {
  const theme = useTheme();
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? null;
  const { data: unread } = useLoad(async () => (clubId ? countUnread(clubId) : 0), [clubId]);
  const n = unread ?? 0;
  if (!clubId) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('notify.bell', { n })}
      hitSlop={10}
      onPress={() => router.push('/notifications')}
      style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={n ? 'notifications' : 'notifications-outline'} size={26} color={theme.text} />
      {n ? (
        <View style={[styles.badge, { backgroundColor: theme.accent, borderColor: theme.background }]}>
          <ThemedText style={styles.badgeText}>{badgeText(n)}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '700' },
});

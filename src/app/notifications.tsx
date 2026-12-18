import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { openEvent, openPlayer, openPost } from '@/components/domain';
import { Card, Divider, Empty, ErrorView, Loading, Screen, T, type IconName } from '@/components/ui';
import { useMarkNotificationRead, useNotifications } from '@/data/queries';
import type { AppNotification, NotificationKind } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { formatRelative } from '@/lib/dates';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const ICONS: Record<NotificationKind, IconName> = {
  rsvp_request: 'help-circle-outline',
  notice: 'megaphone-outline',
  schedule_change: 'swap-horizontal-outline',
  score: 'trophy-outline',
  general: 'notifications-outline',
};

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const list = useNotifications();
  const mark = useMarkNotificationRead();

  const open = (n: AppNotification) => {
    if (!n.readAt) mark.mutate(n.id, { onError: (e) => showError(t('common.error'), e.message) });
    if (n.link?.type === 'event') openEvent(n.link.id);
    if (n.link?.type === 'post') openPost(n.link.id);
    if (n.link?.type === 'join_request') router.push('/approvals');
    if (n.link?.type === 'player') openPlayer(n.link.id);
  };

  if (list.isLoading) return <Loading />;
  if (list.error) return <ErrorView error={list.error} onRetry={list.refetch} />;
  const hasUnread = list.data?.some((n) => !n.readAt);

  return (
    <Screen onRefresh={() => list.refetch()}>
      <Stack.Screen
        options={{
          headerRight: () =>
            hasUnread ? (
              <Pressable onPress={() => mark.mutate('all', { onError: (e) => showError(t('common.error'), e.message) })} accessibilityRole="button" hitSlop={8}>
                <T variant="smallStrong" color={colors.onNavy}>{t('notifications.markAll')}</T>
              </Pressable>
            ) : null,
        }}
      />
      <Card>
        {list.data?.length ? (
          list.data.map((n, i) => (
            <View key={n.id}>
              {i > 0 ? <Divider /> : null}
              <Pressable onPress={() => open(n)} accessibilityRole="button" style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
                <View style={[styles.icon, { backgroundColor: n.readAt ? colors.line2 : colors.orangeBg }]}>
                  <Ionicons name={ICONS[n.kind]} size={20} color={n.readAt ? colors.muted : colors.orangeFg} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant={n.readAt ? 'body' : 'bodyStrong'}>{L(n.title)}</T>
                  {n.body ? <T variant="small">{L(n.body)}</T> : null}
                  <T variant="caption">{formatRelative(n.createdAt, lang)}</T>
                </View>
                {!n.readAt ? <View style={[styles.dot, { backgroundColor: colors.badge }]} accessibilityLabel={t('notifications.unread')} /> : null}
              </Pressable>
            </View>
          ))
        ) : (
          <Empty text={t('notifications.empty')} />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: space.md, paddingVertical: space.md, alignItems: 'flex-start' },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});

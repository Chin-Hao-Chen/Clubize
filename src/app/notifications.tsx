import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, EmptyState, ErrorText, IconTile, Screen } from '@/components/ui';
import { Line, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';
import { describeNotification, relativeTime, type AppNotification } from '@/lib/notification-text';
import { loadNotifications, markAllRead, markRead } from '@/lib/notifications';
import { useLoad } from '@/lib/use-load';

// 通知頁：新的在上面；點一則標成已讀並打開對應頁面；右上角「全部已讀」
export default function NotificationsScreen() {
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const { data, error, reload } = useLoad(async () => (clubId ? loadNotifications(clubId) : []), [clubId]);
  const [actionError, setActionError] = useState<string | null>(null);
  const hasUnread = !!data?.some((n) => !n.read_at);

  const open = (n: AppNotification, href: ReturnType<typeof describeNotification>['href']) => {
    if (!n.read_at) markRead([n.id]).catch((e: Error) => setActionError(e.message));
    if (href) router.push(href);
  };
  const readAll = async () => {
    try {
      await markAllRead(clubId);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: t('notify.title'),
          headerRight: () => (hasUnread ? <Button compact variant="ghost" label={t('notify.markAll')} onPress={readAll} /> : null),
        }}
      />
      <ErrorText message={error ?? actionError} />
      {data && !data.length ? <EmptyState icon="notifications-outline" text={t('notify.none')} /> : null}
      {data?.map((n) => (
        <NotificationRow key={n.id} n={n} onOpen={open} />
      ))}
    </Screen>
  );
}

function NotificationRow({ n, onOpen }: { n: AppNotification; onOpen: (n: AppNotification, href: ReturnType<typeof describeNotification>['href']) => void }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const d = describeNotification(n, t, locale);
  const unread = !n.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? `${t('notify.unread')}, ` : ''}${d.title}, ${d.body}`}
      onPress={() => onOpen(n, d.href)}
      style={({ pressed }) => [styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
      <IconTile name={d.icon} tone={unread ? 'accent' : 'brand'} />
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type={unread ? 'smallBold' : 'small'}>{d.title}</ThemedText>
        {d.body ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {d.body}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>
          {relativeTime(n.created_at, new Date(), t, locale)}
        </ThemedText>
      </View>
      {unread ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start', padding: Spacing.three, borderRadius: Radius.md, borderWidth: Line },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Divider, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useMarkNotificationsRead, useNotifications } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { localeFor } from '@/lib/dates';
import { describeNotification, relativeTime, type AppNotification } from '@/lib/notification-text';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

/** 通知：新的在上面；點一則標成已讀並打開對應頁面；右上角「全部已讀」。 */
function NotificationsScreen() {
  const { colors } = useTheme();
  const { t2, lang } = useLang();
  const list = useNotifications();
  const mark = useMarkNotificationsRead();
  const locale = localeFor(lang);

  if (list.isLoading) return <Loading />;
  if (list.error) return <ErrorView error={list.error} onRetry={list.refetch} />;
  const hasUnread = list.data?.some((n) => !n.read_at);
  const onError = (e: Error) => showError(t2('common.retry'), e.message);

  const open = (n: AppNotification) => {
    const d = describeNotification(n, t2, locale);
    if (!n.read_at) mark.mutate(n.id, { onError });
    if (d.href) router.push(d.href);
  };

  return (
    <Screen onRefresh={() => list.refetch()}>
      <Stack.Screen
        options={{
          title: t2('notify.title'),
          headerRight: () =>
            hasUnread ? (
              <Pressable onPress={() => mark.mutate('all', { onError })} accessibilityRole="button" hitSlop={8}>
                <T variant="smallStrong" color={colors.onHeader}>{t2('notify.markAll')}</T>
              </Pressable>
            ) : null,
        }}
      />
      <Card>
        {list.data?.length ? (
          list.data.map((n, i) => {
            const d = describeNotification(n, t2, locale);
            const unread = !n.read_at;
            return (
              <View key={n.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  onPress={() => open(n)}
                  accessibilityRole="button"
                  accessibilityLabel={`${unread ? `${t2('notify.unread')}, ` : ''}${d.title}, ${d.body}`}
                  style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
                  <View style={[styles.icon, { backgroundColor: unread ? colors.orangeBg : colors.line2 }]}>
                    <Ionicons name={d.icon} size={20} color={unread ? colors.orangeFg : colors.muted} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant={unread ? 'bodyStrong' : 'body'}>{d.title}</T>
                    {d.body ? <T variant="small" numberOfLines={2}>{d.body}</T> : null}
                    <T variant="caption">{relativeTime(n.created_at, new Date(), t2, locale)}</T>
                  </View>
                  {unread ? <View style={[styles.dot, { backgroundColor: colors.badge }]} /> : null}
                </Pressable>
              </View>
            );
          })
        ) : (
          <Empty text={t2('notify.none')} />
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

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function NotificationsScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <NotificationsScreen />
    </RequireRepo>
  );
}

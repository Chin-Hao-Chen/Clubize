import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useNotifications } from '@/data/queries';
import type { ClubEvent, EventKind, Post, Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { formatDayMonth, formatTimeRange, formatWeekday } from '@/lib/dates';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { Chip, T, type ChipTone } from './ui';

export const eventTone: Record<EventKind, ChipTone> = { game: 'orange', practice: 'blue', other: 'ok' };
/** 活動種類的翻譯鍵（字典裡「其他」叫 event）。 */
export const eventKindKey = (kind: EventKind) => `eventType.${kind === 'other' ? 'event' : kind}`;

export const openEvent = (id: string) => router.push({ pathname: '/event/[id]', params: { id } });
export const openPost = (id: string) => router.push({ pathname: '/news/[id]', params: { id } });
export const openTeam = (id: string) => router.push({ pathname: '/team/[id]', params: { id } });
export const openPlayer = (id: string) => router.push({ pathname: '/player/[id]', params: { id } });

/** 日期方塊＋種類標籤＋標題＋時間（行程列表的一列）。 */
export function EventRow({ event, teams, right }: { event: ClubEvent; teams?: Team[]; right?: React.ReactNode }) {
  const { colors } = useTheme();
  const { t, lang } = useLang();
  const eventTeams = (teams ?? []).filter((x) => event.teamIds.includes(x.id));
  return (
    <Pressable
      onPress={() => openEvent(event.id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.eventRow, pressed && { opacity: 0.6 }]}>
      <View style={[styles.dateBlock, { backgroundColor: colors.line2 }]}>
        <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14 }}>{formatDayMonth(event.startsAt, lang)}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{formatWeekday(event.startsAt, lang)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={t(eventKindKey(event.kind))} tone={eventTone[event.kind]} />
          {event.teamIds.length === 0 ? <Chip label={t('event.clubWide')} /> : eventTeams.map((x) => <Chip key={x.id} label={x.shortName ?? x.name} />)}
          {event.cancelled ? <Chip label={t('event.cancelled')} tone="warn" /> : null}
        </View>
        <T variant="bodyStrong" numberOfLines={2}>{event.title}</T>
        <T variant="small">{formatTimeRange(event.startsAt, event.endsAt, lang)}</T>
      </View>
      {right}
    </Pressable>
  );
}

/** 公告列：置頂、對象（全俱樂部或球隊）、日期、標題、內文開頭、縮圖。 */
export function PostRow({ post, teams }: { post: Post; teams?: Team[] }) {
  const { t, lang } = useLang();
  const names = (teams ?? []).filter((x) => post.teamIds.includes(x.id)).map((x) => x.shortName ?? x.name);
  const audience = post.teamIds.length === 0 ? t('news.filterClub') : names.join('、');
  return (
    <Pressable onPress={() => openPost(post.id)} accessibilityRole="button" style={({ pressed }) => [styles.postRow, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {post.pinned ? <Chip label={t('news.pinned')} tone="warn" /> : null}
          {post.needsAck ? <Chip label={t('news.needsAck')} tone="warn" /> : null}
          <T variant="caption">{`${audience} · ${formatDayMonth(post.createdAt, lang)}`}</T>
        </View>
        <T variant="bodyStrong" numberOfLines={2}>{post.title}</T>
        {post.body ? <T variant="small" numberOfLines={2}>{post.body}</T> : null}
      </View>
      {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={styles.thumb} contentFit="cover" /> : null}
    </Pressable>
  );
}

export function NotificationBell() {
  const { colors } = useTheme();
  const { t } = useLang();
  const { data } = useNotifications();
  const unread = data?.filter((n) => !n.read_at).length ?? 0;
  const label = unread ? t('header.notificationsUnread', { count: unread }) : t('header.notifications');
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={styles.bell}>
      <Ionicons name="notifications-outline" size={24} color={colors.onHeader} />
      {unread > 0 ? (
        <View style={[styles.bellBadge, { backgroundColor: colors.badge }]}>
          <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  postRow: { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: space.sm },
  thumb: { width: 72, height: 72, borderRadius: radius.md },
  eventRow: { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: space.sm },
  dateBlock: { width: 68, paddingVertical: space.sm, borderRadius: radius.md, alignItems: 'center' },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  bellBadge: {
    position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9,
    paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});

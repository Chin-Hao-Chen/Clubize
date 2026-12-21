import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDataActions } from '@/data/DataProvider';
import { useNotifications } from '@/data/queries';
import { SPORTS, type ClubEvent, type EventType, type Post, type PostKind, type Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { formatDayMonth, formatTimeRange, formatWeekday } from '@/lib/dates';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { Chip, Segmented, T, type ChipTone } from './ui';

export const eventTone: Record<EventType, ChipTone> = { game: 'orange', practice: 'blue', camp: 'purple', event: 'ok', grading: 'warn' };
export const postTone: Record<PostKind, ChipTone> = { notice: 'orange', report: 'blue', tryout: 'purple', news: 'neutral' };

export const openEvent = (id: string) => router.push({ pathname: '/event/[id]', params: { id } });
export const openPost = (id: string) => router.push({ pathname: '/news/[id]', params: { id } });
export const openTeam = (id: string) => router.push({ pathname: '/team/[id]', params: { id } });
export const openPlayer = (id: string) => router.push({ pathname: '/player/[id]', params: { id } });

/** Date block + type chip + title + time, as in the schedule list. */
export function EventRow({ event, teams, right }: { event: ClubEvent; teams?: Team[]; right?: React.ReactNode }) {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const team = teams?.find((x) => x.id === event.teamId);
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
          <Chip label={t(`eventType.${event.type}`)} tone={eventTone[event.type]} />
          {team ? <Chip label={L(team.name)} /> : event.teamId === null ? <Chip label={t('event.clubWide')} /> : null}
          {event.status === 'cancelled' ? <Chip label={t('event.cancelled')} tone="warn" /> : null}
        </View>
        <T variant="bodyStrong" numberOfLines={2}>{L(event.title)}</T>
        <T variant="small">
          {event.status === 'final' && event.teamScore !== null
            ? `${t('event.final')} ${event.teamScore}–${event.opponentScore}`
            : formatTimeRange(event.startsAt, event.endsAt, lang)}
        </T>
      </View>
      {right}
    </Pressable>
  );
}

export function PostRow({ post, teams }: { post: Post; teams?: Team[] }) {
  const { t, L, lang, isFallback } = useLang();
  const team = teams?.find((x) => x.id === post.teamId);
  return (
    <Pressable onPress={() => openPost(post.id)} accessibilityRole="button" style={({ pressed }) => [styles.postRow, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1, gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip label={t(`postKind.${post.kind}`)} tone={postTone[post.kind]} />
        {post.pinned ? <Chip label={t('news.pinned')} tone="warn" /> : null}
        <T variant="caption">{`${team ? L(team.name) : t('news.filterClub')} · ${formatDayMonth(post.publishedAt, lang)}`}</T>
      </View>
      <T variant="bodyStrong" numberOfLines={2}>{L(post.title)}</T>
      {post.summary ? <T variant="small" numberOfLines={2}>{L(post.summary)}</T> : null}
      {isFallback(post.title) ? <T variant="caption">{t('news.onlyEnglish')}</T> : null}
      </View>
      {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={styles.thumb} contentFit="cover" /> : null}
    </Pressable>
  );
}

export function NotificationBell() {
  const { colors } = useTheme();
  const { t } = useLang();
  const { data } = useNotifications();
  const unread = data?.filter((n) => !n.readAt).length ?? 0;
  const label = unread ? t('header.notificationsUnread', { count: unread }) : t('header.notifications');
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={styles.bell}>
      <Ionicons name="notifications-outline" size={24} color={colors.onNavy} />
      {unread > 0 ? (
        <View style={[styles.bellBadge, { backgroundColor: colors.badge }]}>
          <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Demo mode: a note, and a switch between the demo clubs (one per sport). */
export function DemoBanner() {
  const { colors } = useTheme();
  const { t } = useLang();
  const { demoSport, setDemoSport } = useDataActions();
  return (
    <View style={[styles.banner, { backgroundColor: colors.warnBg }]}>
      <Ionicons name="information-circle-outline" size={18} color={colors.warnFg} />
      <View style={{ flex: 1, gap: space.sm }}>
        <Text style={{ color: colors.warnFg, fontSize: 13 }}>{t('common.demoBanner')}</Text>
        <Segmented
          options={SPORTS.map((s) => ({ key: s, label: t(`sports.${s}`) }))}
          value={demoSport}
          onChange={setDemoSport}
        />
      </View>
    </View>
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
  banner: { flexDirection: 'row', gap: space.sm, alignItems: 'center', padding: space.md, borderRadius: radius.md },
});

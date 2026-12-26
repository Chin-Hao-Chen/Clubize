import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PendingAcks } from '@/components/announcement-ack';
import { EventRow, openEvent, PostRow } from '@/components/domain';
import { LiveGames } from '@/components/live-game-card';
import { Button, Card, Chip, Divider, Empty, ErrorView, Loading, Screen, SectionHeader, T } from '@/components/ui';
import { useAttendance, useAttendanceSummary, useChildRequests, useEvents, useMe, useMyReads, usePosts, useTeamJoins, useTeams } from '@/data/queries';
import type { ClubEvent, Player } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { formatTime, upcomingRange } from '@/lib/dates';
import { homeCards } from '@/lib/home-cards';
import { hasTeam } from '@/lib/schedule';
import { useTheme } from '@/theme/ThemeProvider';

/** 首頁：進行中比賽的比分、每位小孩（或本人）的下一個活動、教練待辦，再來是最新公告。 */
export default function HomeScreen() {
  const { t } = useLang();
  const me = useMe();
  const teams = useTeams();
  const range = upcomingRange(new Date(), 60);
  const events = useEvents({ kind: 'mine' }, range);
  const posts = usePosts('all', { limit: 3 });
  const reads = useMyReads();
  const [pulls, setPulls] = useState(0);

  if (me.isLoading || events.isLoading) return <Loading />;
  if (me.error) return <ErrorView error={me.error} onRetry={me.refetch} />;
  if (events.error) return <ErrorView error={events.error} onRetry={events.refetch} />;

  const refresh = () => {
    me.refetch();
    events.refetch();
    posts.refetch();
    reads.refetch();
    setPulls((n) => n + 1);
  };
  const list = events.data ?? [];
  const cards = me.data ? homeCards(me.data, list) : { children: [], coach: false };
  const nextClubEvent = list.find((e) => !e.cancelled) ?? null;

  return (
    <Screen onRefresh={refresh}>
      <LiveGames pulls={pulls} />

      <PendingAcks />

      {cards.coach ? <CoachCard event={nextClubEvent} /> : null}

      {cards.children.map(({ player, event }) => (
        <ChildCard key={player.id} child={player} event={event} />
      ))}

      <Card>
        <SectionHeader title={t('home.latestNews')} actionLabel={t('common.seeAll')} onAction={() => router.push('/news')} />
        {posts.data?.length ? (
          posts.data.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider /> : null}
              <PostRow post={p} teams={teams.data} />
            </View>
          ))
        ) : (
          <Empty text={t('news.empty')} />
        )}
      </Card>

      {me.data && !hasTeam(me.data) && !cards.coach ? (
        <Card>
          <SectionHeader title={t('schedule.upcoming')} actionLabel={t('common.seeAll')} onAction={() => router.push('/schedule')} />
          {list.length ? (
            list.slice(0, 3).map((e) => <EventRow key={e.id} event={e} teams={teams.data} />)
          ) : (
            <Empty text={t('home.nothingUpcoming')} />
          )}
        </Card>
      ) : null}
    </Screen>
  );
}


function ChildCard({ child, event }: { child: Player; event: ClubEvent | null }) {
  const { t, lang } = useLang();
  const attendance = useAttendance(event?.id);
  const mine = attendance.data?.find((a) => a.playerId === child.id);
  const name = `${child.firstName} ${child.lastName}`.trim();
  return (
    <Card>
      <T variant="small">{t('home.nextFor', { name })}</T>
      {event ? (
        <>
          <EventRow event={event} />
          {event.meetAt ? (
            <T variant="small">{`${t('event.meet')}：${formatTime(event.meetAt, lang)}${event.meetPoint ? ` · ${event.meetPoint}` : ''}`}</T>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Chip
              label={mine?.status ? t('home.yourReply', { status: t(`event.${mine.status}`) }) : t('event.noReply')}
              tone={mine?.status === 'going' ? 'ok' : mine?.status === 'absent' ? 'orange' : 'warn'}
            />
            <Button label={t('home.reply')} onPress={() => openEvent(event.id)} />
          </View>
        </>
      ) : (
        <Empty text={t('home.nothingUpcoming')} />
      )}
    </Card>
  );
}

/** 教練與管理員：待核准的球員請求、下一個活動還有幾人沒回覆，以及新增活動、發公告。 */
function CoachCard({ event }: { event: ClubEvent | null }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const summary = useAttendanceSummary(event?.id, !!event);
  const requests = useChildRequests();
  const joins = useTeamJoins();
  const pending = [...(requests.data ?? []), ...(joins.data ?? [])].filter((r) => r.status === 'pending').length;
  return (
    <Card>
      <T variant="heading">{t('home.coachTools')}</T>
      {pending ? (
        <Button label={t('requests.pending', { count: pending })} icon="person-add-outline" onPress={() => router.push('/requests')} />
      ) : null}
      {event ? (
        <>
          <EventRow event={event} />
          <View style={{ backgroundColor: colors.line2, borderRadius: 12, padding: 12, gap: 2 }}>
            <T variant="title" color={colors.accentText}>{summary.data?.noReply ?? '–'}</T>
            <T variant="caption">{t('home.noReplyCount', { count: summary.data?.noReply ?? 0 })}</T>
          </View>
          <Button label={t('home.viewAttendance')} variant="secondary" icon="people-outline" onPress={() => openEvent(event.id)} />
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Button label={t('editor.newEvent')} icon="calendar-outline" variant="secondary" onPress={() => router.push('/event/edit')} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Button label={t('editor.newPost')} icon="create-outline" variant="secondary" onPress={() => router.push('/news/edit')} />
        </View>
      </View>
    </Card>
  );
}

import { router } from 'expo-router';
import { View } from 'react-native';

import { DemoBanner, EventRow, openEvent, PostRow } from '@/components/domain';
import { Button, Card, Chip, Divider, Empty, ErrorView, Loading, Screen, SectionHeader, T } from '@/components/ui';
import { useRepo } from '@/data/DataProvider';
import {
  useAttendance,
  useAttendanceSummary,
  useEvents,
  useMe,
  usePosts,
  useReadReceipt,
  useTeams,
} from '@/data/queries';
import type { ClubEvent, Player, Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { formatTime } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

/** Home: role cards (parent / coach) first, then the latest news. */
export default function HomeScreen() {
  const repo = useRepo();
  const { t } = useLang();
  const me = useMe();
  const teams = useTeams();
  const from = useNowIso();
  const events = useEvents({ kind: 'mine' }, { from });
  const posts = usePosts('all', { limit: 3 });

  if (me.isLoading || events.isLoading) return <Loading />;
  if (me.error) return <ErrorView error={me.error} onRetry={me.refetch} />;

  const refresh = () => {
    me.refetch();
    events.refetch();
    posts.refetch();
  };
  const nextFor = (teamId: string) => events.data?.find((e) => e.teamId === teamId && e.status !== 'cancelled');

  return (
    <Screen onRefresh={refresh}>
      {repo.mode === 'demo' ? <DemoBanner /> : null}

      {me.data?.children.map((child) => (
        <ChildCard key={child.id} child={child} event={nextFor(child.teamId)} />
      ))}

      {me.data?.staffTeamIds.map((teamId) => (
        <CoachCard key={teamId} team={teams.data?.find((x) => x.id === teamId)} event={nextFor(teamId)} />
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

      {!me.data?.children.length && !me.data?.staffTeamIds.length ? (
        <Card>
          <SectionHeader title={t('schedule.upcoming')} />
          {events.data?.length ? (
            events.data.slice(0, 3).map((e) => <EventRow key={e.id} event={e} teams={teams.data} />)
          ) : (
            <Empty text={t('home.nothingUpcoming')} />
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

/** Start of the current hour, so the query key stays stable between renders. */
function useNowIso() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  return d.toISOString();
}

function ChildCard({ child, event }: { child: Player; event: ClubEvent | undefined }) {
  const { t, L, lang } = useLang();
  const attendance = useAttendance(event?.id);
  const mine = attendance.data?.find((a) => a.playerId === child.id);
  const name = `${child.firstName} ${child.lastName}`;
  return (
    <Card>
      <T variant="small">{t('home.nextFor', { name })}</T>
      {event ? (
        <>
          <EventRow event={event} />
          {event.meetAt ? (
            <T variant="small">{`${t('event.meet')}: ${formatTime(event.meetAt, lang)}${event.meetPoint ? ` · ${L(event.meetPoint)}` : ''}`}</T>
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

function CoachCard({ team, event }: { team: Team | undefined; event: ClubEvent | undefined }) {
  const { colors } = useTheme();
  const { t, L } = useLang();
  const summary = useAttendanceSummary(event?.id, true);
  const notices = usePosts('mine');
  const notice = notices.data?.find((p) => p.teamId === team?.id && p.requiresAck);
  const receipt = useReadReceipt(notice?.id);
  if (!team) return null;
  const unread = receipt.data ? receipt.data.audience - receipt.data.readBy : null;
  return (
    <Card>
      <T variant="heading">{t('home.coachTodo', { team: L(team.name) })}</T>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Kpi value={summary.data?.noReply} label={t('home.noReplyCount', { count: summary.data?.noReply ?? 0 })} color={colors.accentText} />
        {unread !== null ? <Kpi value={unread} label={t('home.unreadCount', { count: unread })} color={colors.accentText} /> : null}
      </View>
      {event ? <Button label={t('home.viewAttendance')} variant="secondary" icon="people-outline" onPress={() => openEvent(event.id)} /> : null}
    </Card>
  );
}

function Kpi({ value, label, color }: { value: number | undefined; label: string; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.line2, borderRadius: 12, padding: 12, gap: 2 }}>
      <T variant="title" color={color}>{value ?? '–'}</T>
      <T variant="caption">{label}</T>
    </View>
  );
}

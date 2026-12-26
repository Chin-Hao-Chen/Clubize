import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { RequireRepo } from '@/data/DataProvider';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { eventKindKey, eventTone } from '@/components/domain';
import { Button, Card, Chip, Divider, ErrorView, Loading, Row, Screen, SectionHeader, T, type IconName } from '@/components/ui';
import { useAttendance, useAttendanceSummary, useClubPlayers, useEvent, useMe, usePlayers, useSetCheckIn, useSetRsvp, useTeams } from '@/data/queries';
import { attendingIds } from '@/data/mappers';
import type { AbsenceReason, ClubEvent, Player, RsvpStatus, Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { mapUrl } from '@/lib/club-info';
import { showError } from '@/lib/confirm';
import { formatFullDate, formatTime, formatTimeRange } from '@/lib/dates';
import { eventActions, repliers } from '@/lib/event-actions';
import { canCoach, type Role } from '@/lib/roles';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const REASONS: AbsenceReason[] = ['sick', 'family', 'school', 'other'];

/** 活動頁：時間、集合、地點；家長與球員回覆出席；教練看統計並點名。 */
function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, t2, lang } = useLang();
  const event = useEvent(id);
  const me = useMe();
  const teams = useTeams();

  if (event.isLoading || me.isLoading) return <Loading />;
  if (event.error) return <ErrorView error={event.error} onRetry={event.refetch} />;
  if (me.error) return <ErrorView error={me.error} onRetry={me.refetch} />;
  const e = event.data!;
  const actions = eventActions(e, me.data!, new Date());
  const eventTeams = (teams.data ?? []).filter((x) => e.teamIds.includes(x.id));
  const mine = repliers(e, me.data!);
  const mustLink = e.kind === 'practice' && !e.cancelled && !mine.length && !canCoach(me.data!.role);
  const venue = e.venue;

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={t(eventKindKey(e.kind))} tone={eventTone[e.kind]} />
          {e.teamIds.length === 0 ? <Chip label={t('event.clubWide')} /> : eventTeams.map((x) => <Chip key={x.id} label={x.name} />)}
          {e.cancelled ? <Chip label={t('event.cancelled')} tone="warn" /> : null}
        </View>
        <T variant="title">{e.title}</T>
        <Detail icon="time-outline" label={t('event.when')} value={`${formatFullDate(e.startsAt, lang)}\n${formatTimeRange(e.startsAt, e.endsAt, lang)}`} />
        {e.meetAt || e.meetPoint ? (
          <Detail
            icon="flag-outline"
            label={t('event.meet')}
            value={[e.meetAt ? formatTime(e.meetAt, lang) : null, e.meetPoint].filter(Boolean).join(' · ')}
          />
        ) : null}
        {venue ? (
          <Detail
            icon="location-outline"
            label={t('event.where')}
            value={[venue.name, venue.address].filter(Boolean).join('\n')}
            action={{ label: t('event.openMaps'), onPress: () => Linking.openURL(mapUrl({ name: venue.name, address: venue.address ?? null }, Platform.OS)) }}
          />
        ) : null}
        {e.notes ? <Detail icon="document-text-outline" label={t('editor.notes')} value={e.notes} /> : null}
      </Card>

      {e.gameId && !e.cancelled ? (
        <Button label={t2('games.openGame')} icon="baseball-outline" onPress={() => router.push({ pathname: '/game/[id]', params: { id: e.gameId! } })} />
      ) : null}

      {mine.map((p) => <RsvpCard key={p.id} event={e} player={p} enabled={actions.canReply} />)}
      {mustLink ? (
        <Card>
          <T variant="small">{t('join.replyHint')}</T>
          <Button label={t('join.goLink')} variant="secondary" icon="person-outline" onPress={() => router.push('/me')} />
        </Card>
      ) : null}

      {actions.canEdit ? (
        <Button
          label={t('editor.editEvent')}
          icon="create-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: '/event/edit', params: { id: e.id } })}
        />
      ) : null}

      {canSeeCoachPanel(me.data!.role) ? <CoachPanel event={e} teams={eventTeams} canCheckIn={actions.canCheckIn} /> : null}
    </Screen>
  );
}

const canSeeCoachPanel = (role: Role) => canCoach(role);

function Detail({ icon, label, value, action }: {
  icon: IconName;
  label: string;
  value: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      <Ionicons name={icon} size={20} color={colors.muted} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="caption">{label}</T>
        <T>{value}</T>
        {action ? (
          <Pressable onPress={action.onPress} accessibilityRole="link" hitSlop={8}>
            <T variant="smallStrong" color={colors.accentText}>{action.label}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function RsvpCard({ event, player, enabled }: { event: ClubEvent; player: Player; enabled: boolean }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const attendance = useAttendance(event.id);
  const setRsvp = useSetRsvp();
  const current = attendance.data?.find((a) => a.playerId === player.id);
  const [pendingAbsent, setPendingAbsent] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const send = (status: RsvpStatus, reason: AbsenceReason | null = null) => {
    setPendingAbsent(false);
    setRsvp.mutate(
      { eventId: event.id, playerId: player.id, status, reason },
      {
        onSuccess: () =>
          setSent(
            status === 'going'
              ? t('event.sentGoing')
              : status === 'maybe'
                ? t('event.sentMaybe')
                : t('event.sentAbsent', { reason: t(`event.reasons.${reason ?? 'other'}`) }),
          ),
      },
    );
  };

  const status = pendingAbsent ? 'absent' : current?.status;
  const options: { key: RsvpStatus; label: string }[] = [
    { key: 'going', label: t('event.going') },
    { key: 'absent', label: t('event.absent') },
    { key: 'maybe', label: t('event.maybe') },
  ];

  return (
    <Card>
      <T variant="heading">{t('event.willAttend', { name: player.firstName })}</T>
      <View style={styles.buttons}>
        {options.map((o) => (
          <View key={o.key} style={{ flex: 1 }}>
            <Button
              label={o.label}
              variant="secondary"
              selected={status === o.key}
              disabled={!enabled || setRsvp.isPending}
              onPress={() => (o.key === 'absent' ? setPendingAbsent(true) : send(o.key))}
            />
          </View>
        ))}
      </View>
      {current?.status === 'absent' && current.reason && !pendingAbsent ? (
        <T variant="small">{`${t('event.reason')}：${t(`event.reasons.${current.reason}`, { defaultValue: current.reason })}`}</T>
      ) : null}
      {pendingAbsent && enabled ? (
        <View style={{ gap: space.sm }}>
          <T variant="small">{t('event.reason')}</T>
          <View style={[styles.buttons, { flexWrap: 'wrap' }]}>
            {REASONS.map((r) => (
              <Pressable
                key={r}
                onPress={() => send('absent', r)}
                accessibilityRole="button"
                style={[styles.reason, { borderColor: colors.line, backgroundColor: colors.card }]}>
                <T variant="small" color={colors.ink}>{t(`event.reasons.${r}`)}</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {sent ? <Chip label={sent} tone="ok" /> : null}
      {setRsvp.error ? <T variant="small" color={colors.danger}>{setRsvp.error.message}</T> : null}
    </Card>
  );
}

function CoachPanel({ event, teams, canCheckIn }: { event: ClubEvent; teams: Team[]; canCheckIn: boolean }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const summary = useAttendanceSummary(event.id, true);
  const s = summary.data;

  return (
    <Card>
      <SectionHeader title={t('event.attendance', { count: s?.total ?? 0 })} />
      {s ? (
        <View style={styles.buttons}>
          {([
            ['going', s.going, colors.okFg],
            ['absent', s.absent, colors.orangeFg],
            ['maybe', s.maybe, colors.warnFg],
            ['noReply', s.noReply, colors.muted],
          ] as const).map(([k, v, c]) => (
            <View key={k} style={[styles.kpi, { backgroundColor: colors.line2 }]}>
              <T variant="title" color={c}>{v}</T>
              <T variant="caption">{t(`event.${k}`)}</T>
            </View>
          ))}
        </View>
      ) : null}
      <T variant="smallStrong">{t('event.checkIn')}</T>
      {teams.map((team) => (
        <TeamCheckIn key={team.id} event={event} team={team} showName={teams.length > 1} canCheckIn={canCheckIn} />
      ))}
      {event.kind === 'practice' ? <DropInCheckIn event={event} teams={teams} canCheckIn={canCheckIn} /> : null}
    </Card>
  );
}

/** 練習時，不在活動球隊上、但回覆會來（或已經點到）的人。 */
function DropInCheckIn({ event, teams, canCheckIn }: { event: ClubEvent; teams: Team[]; canCheckIn: boolean }) {
  const { t } = useLang();
  const attendance = useAttendance(event.id);
  const players = useClubPlayers();
  const others = (players.data ?? []).filter((p) => !p.teamIds.some((id) => event.teamIds.includes(id)));
  const coming = new Set(attendingIds(event.kind, [], attendance.data ?? []));
  const list = others.filter((p) => coming.has(p.id));
  if (!list.length) return null;
  return (
    <View>
      {teams.length ? <T variant="caption">{t('join.othersComing')}</T> : null}
      <CheckInRows event={event} players={list} canCheckIn={canCheckIn} />
    </View>
  );
}

function TeamCheckIn({ event, team, showName, canCheckIn }: { event: ClubEvent; team: Team; showName: boolean; canCheckIn: boolean }) {
  const players = usePlayers(team.id);
  return (
    <View>
      {showName ? <T variant="caption">{team.name}</T> : null}
      <CheckInRows event={event} players={players.data ?? []} canCheckIn={canCheckIn} />
    </View>
  );
}

/** 每位球員一列：回覆狀態與點名開關。 */
function CheckInRows({ event, players, canCheckIn }: { event: ClubEvent; players: Player[]; canCheckIn: boolean }) {
  const { t } = useLang();
  const { colors } = useTheme();
  const attendance = useAttendance(event.id);
  const checkIn = useSetCheckIn();
  // 名字左邊的色點：出席綠、請假橘、不確定黃、未回覆灰
  const dot = (s: RsvpStatus | null | undefined) =>
    s === 'going' ? colors.okFg : s === 'absent' ? colors.orangeFg : s === 'maybe' ? colors.warnFg : colors.line;

  return (
    <View>
      {players.map((p, i) => {
        const a = attendance.data?.find((x) => x.playerId === p.id);
        const reason = a?.status === 'absent' && a.reason ? t(`event.reasons.${a.reason}`, { defaultValue: a.reason }) : null;
        const status = a?.status ? t(`event.${a.status}`) : t('event.noReply');
        return (
          <View key={p.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              title={`${p.jerseyNumber || p.teamIds.length ? `#${p.jerseyNumber ?? '–'} ` : ''}${p.firstName} ${p.lastName}`.trim()}
              subtitle={[status, reason].filter(Boolean).join(' · ')}
              left={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot(a?.status) }} />}
              right={
                <Switch
                  value={!!a?.checkedIn}
                  disabled={!canCheckIn}
                  onValueChange={(present) =>
                    checkIn.mutate({ eventId: event.id, playerId: p.id, present }, { onError: (err) => showError(t('common.error'), err.message) })
                  }
                  accessibilityLabel={`${t('event.present')}: ${p.firstName} ${p.lastName}`}
                />
              }
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: space.sm },
  reason: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  kpi: { flex: 1, borderRadius: radius.md, padding: space.sm, alignItems: 'center' },
});

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function EventScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <EventScreen />
    </RequireRepo>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { eventTone } from '@/components/domain';
import { Button, Card, Chip, Divider, ErrorView, Loading, Row, Screen, SectionHeader, T, type IconName } from '@/components/ui';
import {
  useAttendance,
  useAttendanceSummary,
  useEvent,
  useMe,
  usePermissions,
  usePlayers,
  useSetCheckIn,
  useSetRsvp,
  useTeams,
} from '@/data/queries';
import { myPlayers, type AbsenceReason, type ClubEvent, type Player, type RsvpStatus } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { formatFullDate, formatTime, formatTimeRange } from '@/lib/dates';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const REASONS: AbsenceReason[] = ['sick', 'family', 'school', 'other'];

function mapsUrl(query: string) {
  const q = encodeURIComponent(query);
  if (Platform.OS === 'ios') return `http://maps.apple.com/?q=${q}`;
  if (Platform.OS === 'android') return `geo:0,0?q=${q}`;
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L, lang } = useLang();
  const event = useEvent(id);
  const me = useMe();
  const teams = useTeams();
  const perms = usePermissions();

  if (event.isLoading || me.isLoading) return <Loading />;
  if (event.error) return <ErrorView error={event.error} onRetry={event.refetch} />;
  const e = event.data!;
  const team = teams.data?.find((x) => x.id === e.teamId);
  const isStaff = !!e.teamId && (me.data?.staffTeamIds.includes(e.teamId) || me.data?.isClubAdmin);
  const mine = (me.data ? myPlayers(me.data) : []).filter((c) => !e.teamId || c.teamId === e.teamId);
  const where = [e.locationName, e.locationAddress].filter(Boolean).join(', ');

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={t(`eventType.${e.type}`)} tone={eventTone[e.type]} />
          <Chip label={team ? L(team.name) : t('event.clubWide')} />
          {e.status === 'cancelled' ? <Chip label={t('event.cancelled')} tone="warn" /> : null}
        </View>
        <T variant="title">{L(e.title)}</T>
        {e.status === 'final' && e.teamScore !== null ? (
          <T variant="heading">{`${t('event.final')}: ${e.teamScore}–${e.opponentScore}`}</T>
        ) : null}
        <Detail icon="time-outline" label={t('event.when')} value={`${formatFullDate(e.startsAt, lang)}\n${formatTimeRange(e.startsAt, e.endsAt, lang)}`} />
        {e.meetAt ? (
          <Detail icon="flag-outline" label={t('event.meet')} value={`${formatTime(e.meetAt, lang)}${e.meetPoint ? ` · ${L(e.meetPoint)}` : ''}`} />
        ) : null}
        {where ? (
          <Detail
            icon="location-outline"
            label={t('event.where')}
            value={`${where}${e.isHome === null ? '' : ` · ${e.isHome ? t('event.home') : t('event.away')}`}`}
            action={{ label: t('event.openMaps'), onPress: () => Linking.openURL(mapsUrl(where)) }}
          />
        ) : null}
        {e.kit ? <Detail icon="shirt-outline" label={t('event.kit')} value={L(e.kit)} /> : null}
      </Card>

      {e.status === 'scheduled'
        ? mine.map((p) => <RsvpCard key={p.id} event={e} player={p} />)
        : null}

      {perms.canEditTeam(e.teamId) ? (
        <Button
          label={t('editor.editEvent')}
          icon="create-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: '/event/edit', params: { id: e.id } })}
        />
      ) : null}

      {isStaff ? <CoachPanel event={e} /> : null}
    </Screen>
  );
}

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

function RsvpCard({ event, player }: { event: ClubEvent; player: Player }) {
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
              disabled={setRsvp.isPending}
              onPress={() => (o.key === 'absent' ? setPendingAbsent(true) : send(o.key))}
            />
          </View>
        ))}
      </View>
      {pendingAbsent ? (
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

function CoachPanel({ event }: { event: ClubEvent }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const summary = useAttendanceSummary(event.id, true);
  const attendance = useAttendance(event.id);
  const players = usePlayers(event.teamId);
  const checkIn = useSetCheckIn();
  const s = summary.data;

  const statusChip = (status: RsvpStatus | null | undefined) =>
    status === 'going' ? <Chip label={t('event.going')} tone="ok" />
      : status === 'absent' ? <Chip label={t('event.absent')} tone="orange" />
        : status === 'maybe' ? <Chip label={t('event.maybe')} tone="warn" />
          : <Chip label={t('event.noReply')} />;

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
      {players.data?.map((p, i) => {
        const a = attendance.data?.find((x) => x.playerId === p.id);
        return (
          <View key={p.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              title={`#${p.jerseyNumber ?? '–'} ${p.firstName} ${p.lastName}`}
              left={statusChip(a?.status)}
              right={
                <Switch
                  value={!!a?.checkedIn}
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
    </Card>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: space.sm },
  reason: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  kpi: { flex: 1, borderRadius: radius.md, padding: space.sm, alignItems: 'center' },
});

import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, SwitchRow, TextField } from '@/components/form';
import { Button, Card, Chip, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useDecideJoin, useJoinRequests, usePermissions, usePlayers, useTeams } from '@/data/queries';
import type { JoinRequest, StaffRole } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { ageOn, clubDateKey, formatRelative, toSwissDate } from '@/lib/dates';
import { showError } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Join requests waiting for the club. Club admins decide on everyone; coaches on
 * parents and players of their own teams. Nothing here involves platform staff.
 */
export default function ApprovalsScreen() {
  const { t } = useLang();
  const perms = usePermissions();
  const requests = useJoinRequests(perms.canApprove);

  if (perms.loading || requests.isLoading) return <Loading />;
  if (!perms.canApprove) return <ErrorView error={t('approvals.notAllowed')} />;
  if (requests.error) return <ErrorView error={requests.error} onRetry={requests.refetch} />;

  return (
    <Screen onRefresh={() => requests.refetch()}>
      <T variant="small">{perms.isClubAdmin ? t('approvals.introAdmin') : t('approvals.introCoach')}</T>
      {requests.data?.length ? (
        requests.data.map((r) => <RequestCard key={r.id} request={r} />)
      ) : (
        <Card>
          <Empty text={t('approvals.empty')} />
        </Card>
      )}
    </Screen>
  );
}

const NEW = 'new';

function RequestCard({ request: r }: { request: JoinRequest }) {
  const { colors } = useTheme();
  const { t, L, lang } = useLang();
  const perms = usePermissions();
  const teams = useTeams();
  const decide = useDecideJoin();

  const [teamId, setTeamId] = useState<string | null>(r.teamId);
  const players = usePlayers(r.role === 'staff' ? null : teamId);
  const childName = `${r.childFirstName ?? ''} ${r.childLastName ?? ''}`.trim();
  const lookFor = (r.role === 'parent' ? childName : r.fullName).toLowerCase();
  const match = players.data?.find((p) => `${p.firstName} ${p.lastName}`.toLowerCase() === lookFor);
  const [player, setPlayer] = useState<string | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole>('coach');
  const [makeAdmin, setMakeAdmin] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const team = teams.data?.find((x) => x.id === teamId);
  const chosenPlayer = player ?? match?.id ?? NEW;
  const today = clubDateKey(new Date());
  const teamChoices = perms.isClubAdmin
    ? teams.data ?? []
    : (teams.data ?? []).filter((x) => perms.staffTeamIds.includes(x.id));

  const onApprove = () =>
    decide.mutate(
      {
        id: r.id,
        approve: true,
        options: {
          playerId: r.role === 'staff' || chosenPlayer === NEW ? null : chosenPlayer,
          staffRole,
          makeAdmin: r.role === 'staff' && makeAdmin,
          teamId,
        },
      },
      { onError: (e) => showError(t('common.error'), e.message) },
    );

  const onReject = () =>
    decide.mutate({ id: r.id, approve: false, note: note.trim() || null }, { onError: (e) => showError(t('common.error'), e.message) });

  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip label={t(`roles.${r.role}`)} tone={r.role === 'staff' ? 'purple' : r.role === 'parent' ? 'blue' : 'ok'} />
        {team ? <Chip label={L(team.name)} /> : null}
        <T variant="caption">{formatRelative(r.createdAt, lang)}</T>
      </View>
      <View style={{ gap: 2 }}>
        <T variant="heading">{r.fullName}</T>
        {r.email ? <T variant="small">{r.email}</T> : null}
        {r.role === 'parent' ? (
          <T variant="small">
            {t('approvals.parentOf', {
              child: childName,
              born: r.childBirthDate ? ` · ${toSwissDate(r.childBirthDate)} (${ageOn(r.childBirthDate, today)})` : '',
            })}
          </T>
        ) : null}
        {r.role === 'player' && r.birthDate ? (
          <T variant="small">{t('approvals.born', { date: toSwissDate(r.birthDate), age: ageOn(r.birthDate, today) })}</T>
        ) : null}
        {r.message ? <T variant="small" style={{ fontStyle: 'italic' }}>{`“${r.message}”`}</T> : null}
      </View>

      {teamChoices.length > 1 || (r.role === 'staff' && perms.isClubAdmin) ? (
        <ChoiceChips
          label={r.role === 'staff' ? t('approvals.coachOf') : t('editor.team')}
          options={[
            ...(r.role === 'staff' ? [{ key: '', label: t('join.noTeam') }] : []),
            ...teamChoices.map((x) => ({ key: x.id, label: L(x.name) })),
          ]}
          value={teamId ?? ''}
          onChange={(k) => {
            setTeamId(k || null);
            setPlayer(null);
          }}
        />
      ) : null}

      {r.role === 'staff' ? (
        <>
          {teamId ? (
            <ChoiceChips<StaffRole>
              label={t('approvals.staffRole')}
              options={(['head_coach', 'coach', 'team_admin'] as const).map((k) => ({ key: k, label: t(`staffRole.${k}`) }))}
              value={staffRole}
              onChange={setStaffRole}
            />
          ) : null}
          <SwitchRow label={t('approvals.makeAdmin')} hint={t('approvals.makeAdminHint')} value={makeAdmin} onChange={setMakeAdmin} />
        </>
      ) : (
        <ChoiceChips
          label={r.role === 'parent' ? t('approvals.linkChild') : t('approvals.linkPlayer')}
          options={[
            { key: NEW, label: t('approvals.addNew', { name: r.role === 'parent' ? childName : r.fullName }) },
            ...(players.data ?? []).map((p) => ({ key: p.id, label: `${p.jerseyNumber ? `#${p.jerseyNumber} ` : ''}${p.firstName} ${p.lastName}` })),
          ]}
          value={chosenPlayer}
          onChange={setPlayer}
          hint={match && chosenPlayer === match.id ? t('approvals.matchFound') : undefined}
        />
      )}

      {rejecting ? (
        <>
          <TextField label={t('approvals.note')} value={note} onChangeText={setNote} multiline maxLength={500} hint={t('approvals.noteHint')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={t('common.cancel')} variant="secondary" onPress={() => setRejecting(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('approvals.reject')} variant="danger" onPress={onReject} disabled={decide.isPending} />
            </View>
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label={t('approvals.reject')} variant="secondary" onPress={() => setRejecting(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('approvals.approve')}
              icon="checkmark"
              onPress={onApprove}
              disabled={decide.isPending || (r.role !== 'staff' && !teamId)}
            />
          </View>
        </View>
      )}
      {r.role === 'staff' && !perms.isClubAdmin ? <T variant="caption" color={colors.danger}>{t('approvals.adminOnly')}</T> : null}
    </Card>
  );
}

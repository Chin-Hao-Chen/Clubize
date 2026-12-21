import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, SwitchRow } from '@/components/form';
import { roleErrorText } from '@/components/MemberRoles';
import { Button, Card, Divider, Empty, ErrorView, Loading, Row, Screen, T } from '@/components/ui';
import { useClubPeople, useMe, usePermissions, usePlayers, useRoleAdmin, useTeams, type RoleAction } from '@/data/queries';
import type { ClubPerson, LinkedPlayer, StaffRole, Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';

const STAFF_ROLES: StaffRole[] = ['head_coach', 'coach', 'team_admin'];

/**
 * Club admins: add or remove the roles of one person. One account can hold several roles
 * (e.g. club admin and parent); removing one keeps the others.
 */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const perms = usePermissions();
  const people = useClubPeople(perms.isClubAdmin);
  const teams = useTeams();

  if (perms.loading || people.isLoading || teams.isLoading) return <Loading />;
  if (!perms.isClubAdmin) return <Screen><Card><Empty text={t('members.notAllowed')} /></Card></Screen>;
  if (people.error) return <ErrorView error={people.error} onRetry={people.refetch} />;
  const person = people.data?.find((p) => p.userId === id);
  if (!person) return <Screen><Card><Empty text={t('members.notFound')} /></Card></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: person.name || t('teamAdmin.noName') }} />
      <T variant="small">{t('members.editIntro')}</T>
      <AdminCard person={person} />
      <StaffCard person={person} teams={teams.data ?? []} />
      <PlayersCard person={person} teams={teams.data ?? []} kind="parent" />
      <PlayersCard person={person} teams={teams.data ?? []} kind="player" />
    </Screen>
  );
}

function useRun() {
  const { t } = useLang();
  const m = useRoleAdmin();
  const run = (a: RoleAction, onSuccess?: () => void) =>
    m.mutate(a, { onSuccess, onError: (e) => showError(t('common.error'), roleErrorText(e.message, t)) });
  return { run, busy: m.isPending };
}

function AdminCard({ person }: { person: ClubPerson }) {
  const { t } = useLang();
  const me = useMe();
  const { run, busy } = useRun();
  const change = async (admin: boolean) => {
    if (busy) return;
    if (!admin && person.userId === me.data?.userId &&
      !(await confirmAction(t('members.selfAdminTitle'), t('members.selfAdminBody'), t('members.selfAdminOk'), t('common.cancel')))) {
      return;
    }
    run({ kind: 'admin', userId: person.userId, admin });
  };
  return (
    <Card>
      <SwitchRow label={t('me.clubAdmin')} hint={t('members.adminHint')} value={person.isAdmin} onChange={change} />
    </Card>
  );
}

function StaffCard({ person, teams }: { person: ClubPerson; teams: Team[] }) {
  const { t, L } = useLang();
  const { run, busy } = useRun();
  const [team, setTeam] = useState<string | null>(null);
  const [role, setRole] = useState<StaffRole>('coach');
  const taken = new Set(person.staff.map((s) => s.teamId));
  const options = teams.filter((x) => !taken.has(x.id)).map((x) => ({ key: x.id, label: L(x.name) }));
  const teamName = (teamId: string) => {
    const x = teams.find((y) => y.id === teamId);
    return x ? L(x.name) : '—';
  };

  return (
    <Card>
      <T variant="heading">{t('members.coachRole')}</T>
      {person.staff.map((s, i) => (
        <View key={s.teamId}>
          {i > 0 ? <Divider /> : null}
          <Row
            title={teamName(s.teamId)}
            subtitle={t(`staffRole.${s.role}`)}
            right={<Button label={t('teamAdmin.remove')} variant="secondary" disabled={busy}
              onPress={() => run({ kind: 'staff', userId: person.userId, teamId: s.teamId, role: null })} />}
          />
        </View>
      ))}
      {!person.staff.length ? <T variant="small">{t('members.noneYet')}</T> : null}
      {options.length ? (
        <>
          <Divider />
          <ChoiceChips label={t('members.addCoach')} options={options} value={team} onChange={setTeam} />
          <ChoiceChips options={STAFF_ROLES.map((r) => ({ key: r, label: t(`staffRole.${r}`) }))} value={role} onChange={setRole} />
          <Button
            label={t('members.add')}
            icon="add"
            variant="secondary"
            disabled={!team || busy}
            onPress={() => team && run({ kind: 'staff', userId: person.userId, teamId: team, role }, () => setTeam(null))}
          />
        </>
      ) : null}
    </Card>
  );
}

/** Parent of a child, or the player's own account: pick a team, then the player. */
function PlayersCard({ person, teams, kind }: { person: ClubPerson; teams: Team[]; kind: 'parent' | 'player' }) {
  const { t, L } = useLang();
  const { run, busy } = useRun();
  const [team, setTeam] = useState<string | null>(null);
  const [player, setPlayer] = useState<string | null>(null);
  const players = usePlayers(team);
  const linked: LinkedPlayer[] = kind === 'parent' ? person.children : person.ownPlayers;
  const linkedIds = new Set(linked.map((p) => p.playerId));
  const choices = (players.data ?? []).filter((p) => !linkedIds.has(p.id)).map((p) => ({ key: p.id, label: `${p.firstName} ${p.lastName}` }));
  const abbr = (teamId: string) => teams.find((x) => x.id === teamId)?.abbr ?? '';

  return (
    <Card>
      <T variant="heading">{kind === 'parent' ? t('members.parentRole') : t('members.playerRole')}</T>
      <T variant="caption">{kind === 'parent' ? t('members.parentHint') : t('members.playerHint')}</T>
      {linked.map((p, i) => (
        <View key={p.playerId}>
          {i > 0 ? <Divider /> : null}
          <Row
            title={`${p.firstName} ${p.lastName}`}
            subtitle={abbr(p.teamId)}
            right={<Button label={t('teamAdmin.remove')} variant="secondary" disabled={busy}
              onPress={() => run({ kind, userId: person.userId, playerId: p.playerId, linked: false })} />}
          />
        </View>
      ))}
      {!linked.length ? <T variant="small">{t('members.noneYet')}</T> : null}
      <Divider />
      <ChoiceChips
        label={kind === 'parent' ? t('members.addChild') : t('members.addOwnPlayer')}
        options={teams.map((x) => ({ key: x.id, label: L(x.name) }))}
        value={team}
        onChange={(k) => { setTeam(k); setPlayer(null); }}
      />
      {team && players.data ? (
        choices.length ? (
          <ChoiceChips options={choices} value={player} onChange={setPlayer} />
        ) : (
          <T variant="caption">{t('members.noPlayers')}</T>
        )
      ) : null}
      <Button
        label={t('members.add')}
        icon="add"
        variant="secondary"
        disabled={!player || busy}
        onPress={() => player && run({ kind, userId: person.userId, playerId: player, linked: true }, () => setPlayer(null))}
      />
    </Card>
  );
}

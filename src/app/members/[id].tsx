import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { ChoiceChips, MultiChips, TextField } from '@/components/form';
import { Avatar, Button, Card, Divider, Empty, Loading, Row, Screen, Segmented, SectionHeader, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, useClubPlayers, useMe, useMembers, usePlayer, usePlayers, useStaffTeams, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { confirmAction, showError } from '@/lib/confirm';
import { memberActions } from '@/lib/members';
import { canCoach, roleKey, type Role } from '@/lib/roles';

/** 綁定的一位球員：顯示名字，可以解除。 */
function LinkedPlayer({ playerId, label, onUnlink }: { playerId: string; label: string; onUnlink?: () => void }) {
  const { t } = useLang();
  const p = usePlayer(playerId);
  const name = p.data ? `${p.data.firstName} ${p.data.lastName}`.trim() : '…';
  return (
    <View style={{ gap: 6 }}>
      <Row left={<Avatar url={null} text={p.data?.jerseyNumber ?? logoInitial(name)} size={32} />} title={name} subtitle={label} onPress={() => openPlayer(playerId)} />
      {onUnlink ? <Button label={t('members.unlink')} variant="secondary" icon="unlink-outline" onPress={onUnlink} /> : null}
    </View>
  );
}

/** 負責球隊：把這位教練職員（或管理員）指派到一隊或多隊。 */
function TeamsInCharge({ userId }: { userId: string }) {
  const { t } = useLang();
  const teams = useTeams();
  const mine = useStaffTeams(userId);
  const set = useClubAction((repo, v: { teamId: string; on: boolean }) => repo.setTeamStaff(v.teamId, userId, v.on));
  const list = (teams.data ?? []).filter((x) => !x.archived);
  const value = (mine.data ?? []).filter((id) => list.some((x) => x.id === id));

  // 一次只會點一隊：找出跟目前不同的那一隊
  const change = async (next: string[]) => {
    const teamId = [...next, ...value].find((id) => next.includes(id) !== value.includes(id));
    if (!teamId || set.isPending) return;
    try {
      await set.mutateAsync({ teamId, on: next.includes(teamId) });
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Card>
      <SectionHeader title={t('members.teamsInCharge')} />
      {teams.isLoading || mine.isLoading ? <Loading /> : list.length ? (
        <>
          <T variant="small">{t('members.teamsInChargeHint')}</T>
          <MultiChips options={list.map((x) => ({ key: x.id, label: x.name }))} value={value} onChange={change} />
        </>
      ) : <Empty text="—" />}
    </Card>
  );
}

const NO_TEAM = 'none';

function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, t2 } = useLang();
  const me = useMe();
  const allowed = canCoach(me.data?.role);
  const members = useMembers(allowed);
  const teams = useTeams();
  const [teamId, setTeamId] = useState<string | null>(null);
  // 「沒有球隊」列出俱樂部裡還沒分隊的球員
  const onTeam = usePlayers(teamId === NO_TEAM ? null : teamId);
  const club = useClubPlayers();
  const players = teamId === NO_TEAM ? { isLoading: club.isLoading, data: club.data?.filter((p) => !p.teamIds.length) } : onTeam;
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const run = useClubAction(async (repo, f: (r: typeof repo) => Promise<unknown>) => f(repo));

  if (me.isLoading || members.isLoading) return <Loading />;
  const target = members.data?.find((m) => m.userId === id);
  if (!allowed || !target || !me.data) return <Screen><Empty text={t('members.notFound')} /></Screen>;

  const adminCount = (members.data ?? []).filter((m) => m.role === 'admin').length;
  const can = memberActions(target, { userId: me.data.userId, role: me.data.role }, adminCount);
  const isAdmin = me.data.role === 'admin';

  const act = async (f: Parameters<typeof run.mutateAsync>[0]) => {
    try {
      await run.mutateAsync(f);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      showError(t('common.error'), /last admin/.test(msg) ? t('members.lastAdmin') : msg);
      return false;
    }
  };

  const remove = async () => {
    const ok = await confirmAction(t('members.removeTitle', { name: target.name }), t('members.removeBody'), t('members.remove'), t('common.cancel'));
    if (ok && (await act((r) => r.removeMember(target.userId)))) router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: target.name || t('members.title') }} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar url={null} text={logoInitial(target.name || '?')} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="heading">{target.name || '—'}</T>
            <T variant="small">{[t2(roleKey(target.role)), target.title].filter(Boolean).join(' · ')}</T>
          </View>
        </View>
      </Card>

      {can.canChangeRole ? (
        <Card>
          <SectionHeader title={t('members.role')} />
          <Segmented<Role>
            options={can.roleOptions.map((r) => ({ key: r, label: t2(roleKey(r)) }))}
            value={target.role}
            onChange={(r) => { if (r !== target.role) act((repo) => repo.setMemberRole(target.userId, r)); }}
          />
        </Card>
      ) : null}

      {isAdmin && can.lastAdmin ? (
        <Card>
          <SectionHeader title={t('members.role')} />
          <T variant="small">{t('members.lastAdmin')}</T>
        </Card>
      ) : null}

      {can.canAssignTeams ? <TeamsInCharge userId={target.userId} /> : null}

      {isAdmin && target.role !== 'member' ? (
        <Card>
          <TextField label={t('members.jobTitle')} value={title ?? target.title ?? ''} onChangeText={setTitle} placeholder={t('members.jobTitleHint')} maxLength={40} />
          <Button
            label={t('members.saveTitle')}
            variant="secondary"
            disabled={title === null || run.isPending}
            onPress={async () => { if (await act((r) => r.setMemberTitle(target.userId, title?.trim() || null))) setTitle(null); }}
          />
        </Card>
      ) : null}

      <Card>
        <SectionHeader title={t('members.links')} />
        {target.playerIds.map((p) => (
          <LinkedPlayer key={`p-${p}`} playerId={p} label={t('player.title')} onUnlink={can.canLink ? () => act((r) => r.linkPlayerUser(p, null)) : undefined} />
        ))}
        {target.childIds.map((p) => (
          <LinkedPlayer key={`c-${p}`} playerId={p} label={t('members.asParent')} onUnlink={can.canLink ? () => act((r) => r.removeGuardian(p, target.userId)) : undefined} />
        ))}
        {!target.playerIds.length && !target.childIds.length ? <Empty text="—" /> : null}
        {can.canLink ? (
          <>
            <Divider />
            <T variant="small">{t('members.linkHint')}</T>
            <ChoiceChips options={[...(teams.data ?? []).map((x) => ({ key: x.id, label: x.name })), { key: NO_TEAM, label: t('join.noTeam') }]} value={teamId} onChange={(k) => { setTeamId(k); setPlayerId(null); }} />
            {teamId ? (
              players.isLoading ? <Loading /> : (
                <ChoiceChips
                  options={(players.data ?? []).map((p) => ({ key: p.id, label: `${p.jerseyNumber ? `#${p.jerseyNumber} ` : ''}${p.firstName} ${p.lastName}`.trim() }))}
                  value={playerId}
                  onChange={setPlayerId}
                />
              )
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label={t('members.asPlayer')} variant="secondary" disabled={!playerId || run.isPending}
                  onPress={async () => { if (playerId && (await act((r) => r.linkPlayerUser(playerId, target.userId)))) setPlayerId(null); }} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label={t('members.asParent')} variant="secondary" disabled={!playerId || run.isPending}
                  onPress={async () => { if (playerId && (await act((r) => r.addGuardian(playerId, target.userId)))) setPlayerId(null); }} />
              </View>
            </View>
          </>
        ) : null}
      </Card>

      {can.canRemove && target.userId !== me.data.userId ? (
        <Button label={t('members.remove')} variant="danger" icon="person-remove-outline" onPress={remove} disabled={run.isPending} />
      ) : null}
    </Screen>
  );
}

export default function MemberRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <MemberScreen />
    </RequireRepo>
  );
}

import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/form';
import { Button, Card, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useChildRequests, useClubAction, useClubPlayers, useMe, usePlayer, useTeamJoins, useTeams } from '@/data/queries';
import type { ChildRequest, TeamJoin } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { childErrorKey, sameName } from '@/lib/children';
import { showError } from '@/lib/confirm';
import { parseJersey } from '@/lib/members';
import { canCoach } from '@/lib/roles';

type Decision = { approve: boolean; jersey: number | null };

/** 一張待核准的卡：說明、可選的背號、拒絕與核准。 */
function DecisionCard({ text, warning, askJersey, busy, decide }: {
  text: string;
  warning?: string | null;
  askJersey: boolean;
  busy: boolean;
  decide: (d: Decision) => Promise<unknown>;
}) {
  const { t } = useLang();
  const [jersey, setJersey] = useState('');
  const parsed = parseJersey(jersey);
  const go = async (approve: boolean) => {
    try {
      await decide({ approve, jersey: approve && parsed.ok ? parsed.value : null });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = childErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };
  return (
    <Card>
      <T variant="bodyStrong">{text}</T>
      {warning ? <T variant="small">{warning}</T> : null}
      {askJersey ? (
        <TextField label={t('requests.jerseyOptional')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" maxLength={2} error={parsed.ok ? null : t('roster.badJersey')} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={t('requests.decline')} variant="secondary" disabled={busy} onPress={() => go(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('requests.approve')} disabled={busy || !parsed.ok} onPress={() => go(true)} />
        </View>
      </View>
    </Card>
  );
}

/** 連結球員的請求（本人或小孩）。舊版 App 送的可能是新名字加球隊，可以順便給背號。 */
function LinkCard({ req, teamNames }: { req: ChildRequest; teamNames: (ids: string[]) => string }) {
  const { t } = useLang();
  const player = usePlayer(req.playerId ?? '');
  const decide = useClubAction((repo, v: Decision) => repo.decideChildLink(req.id, v.approve, v.jersey));
  const isNew = !req.playerId;
  const self = req.relation === 'self';
  const child = isNew
    ? `${req.firstName ?? ''} ${req.lastName ?? ''}`.trim()
    : player.data ? `${player.data.firstName} ${player.data.lastName}`.trim() : '…';
  const team = teamNames(req.teamId ? [req.teamId] : (player.data?.teamIds ?? []));
  const key = isNew ? (self ? 'newSelf' : 'newChild') : self ? (team ? 'existingSelf' : 'existingSelfNoTeam') : team ? 'existing' : 'existingNoTeam';
  return <DecisionCard text={t(`requests.${key}`, { parent: req.requesterName || '—', child, team })} askJersey={isNew} busy={decide.isPending} decide={decide.mutateAsync} />;
}

/** 申請加入球隊；俱樂部有同名球員時提醒教練，避免同一個人有兩份資料。 */
function JoinCard({ join, teamNames }: { join: TeamJoin; teamNames: (ids: string[]) => string }) {
  const { t } = useLang();
  const players = useClubPlayers();
  const decide = useClubAction((repo, v: Decision) => repo.decideTeamJoin(join.id, v.approve, v.jersey));
  const p = players.data?.find((x) => x.id === join.playerId);
  const twins = p ? sameName(players.data ?? [], p.firstName, p.lastName).filter((x) => x.id !== p.id) : [];
  return (
    <DecisionCard
      text={t('requests.join', { parent: join.requesterName || '—', child: p ? `${p.firstName} ${p.lastName}`.trim() : '…', team: teamNames([join.teamId]) })}
      warning={twins.length ? t('requests.sameName', { teams: twins.map((x) => teamNames(x.teamIds) || t('join.noTeam')).join('、') }) : null}
      askJersey
      busy={decide.isPending}
      decide={decide.mutateAsync}
    />
  );
}

/** 待核准的球員請求：連結球員、加入球隊。管理員與教練職員處理。 */
function RequestsScreen() {
  const { t } = useLang();
  const me = useMe();
  const allowed = canCoach(me.data?.role);
  const requests = useChildRequests(allowed);
  const joins = useTeamJoins(allowed);
  const teams = useTeams();
  const refresh = () => { requests.refetch(); joins.refetch(); };

  if (me.isLoading || (allowed && (requests.isLoading || joins.isLoading))) return <Loading />;
  const failed = requests.error ?? joins.error;
  if (failed) return <ErrorView error={failed} onRetry={refresh} />;
  const links = (requests.data ?? []).filter((r) => r.status === 'pending');
  const waiting = (joins.data ?? []).filter((j) => j.status === 'pending');
  const teamNames = (ids: string[]) => ids.map((id) => teams.data?.find((x) => x.id === id)?.name).filter(Boolean).join('、');

  return (
    <Screen onRefresh={refresh}>
      <Stack.Screen options={{ title: t('requests.title') }} />
      {links.map((r) => <LinkCard key={r.id} req={r} teamNames={teamNames} />)}
      {waiting.map((j) => <JoinCard key={j.id} join={j} teamNames={teamNames} />)}
      {links.length || waiting.length ? null : <Empty text={t('requests.none')} />}
    </Screen>
  );
}

export default function RequestsRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <RequestsScreen />
    </RequireRepo>
  );
}

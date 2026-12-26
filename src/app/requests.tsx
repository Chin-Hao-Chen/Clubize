import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/form';
import { Button, Card, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useChildRequests, useClubAction, useMe, usePlayer, useTeams } from '@/data/queries';
import type { ChildRequest } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { childErrorKey } from '@/lib/children';
import { showError } from '@/lib/confirm';
import { parseJersey } from '@/lib/members';
import { canCoach } from '@/lib/roles';

/** 一筆連結球員的請求（本人或小孩）：選名單上的球員只需核准；輸入新名字時可以順便給背號。 */
function RequestCard({ req, teamName }: { req: ChildRequest; teamName: string }) {
  const { t } = useLang();
  const player = usePlayer(req.playerId ?? '');
  const [jersey, setJersey] = useState('');
  const decide = useClubAction((repo, v: { approve: boolean; jersey: number | null }) => repo.decideChildLink(req.id, v.approve, v.jersey));
  const isNew = !req.playerId;
  const text = req.relation === 'self' ? (isNew ? 'requests.newSelf' : 'requests.existingSelf') : isNew ? 'requests.newChild' : 'requests.existing';
  const child = isNew
    ? `${req.firstName ?? ''} ${req.lastName ?? ''}`.trim()
    : player.data ? `${player.data.firstName} ${player.data.lastName}`.trim() : '…';
  const parsed = parseJersey(jersey);

  const go = async (approve: boolean) => {
    try {
      await decide.mutateAsync({ approve, jersey: approve && parsed.ok ? parsed.value : null });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = childErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };

  return (
    <Card>
      <T variant="bodyStrong">
        {t(text, { parent: req.requesterName || '—', child, team: teamName })}
      </T>
      {isNew ? (
        <TextField label={t('requests.jerseyOptional')} value={jersey} onChangeText={setJersey} keyboardType="number-pad" maxLength={2} error={parsed.ok ? null : t('roster.badJersey')} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={t('requests.decline')} variant="secondary" disabled={decide.isPending} onPress={() => go(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('requests.approve')} disabled={decide.isPending || !parsed.ok} onPress={() => go(true)} />
        </View>
      </View>
    </Card>
  );
}

/** 待核准的球員請求：管理員與教練職員處理。 */
function RequestsScreen() {
  const { t } = useLang();
  const me = useMe();
  const allowed = canCoach(me.data?.role);
  const requests = useChildRequests(allowed);
  const teams = useTeams();

  if (me.isLoading || (allowed && requests.isLoading)) return <Loading />;
  if (requests.error) return <ErrorView error={requests.error} onRetry={requests.refetch} />;
  const pending = (requests.data ?? []).filter((r) => r.status === 'pending');
  const teamName = (id: string) => teams.data?.find((x) => x.id === id)?.name ?? '';

  return (
    <Screen onRefresh={() => requests.refetch()}>
      <Stack.Screen options={{ title: t('requests.title') }} />
      {pending.length ? pending.map((r) => <RequestCard key={r.id} req={r} teamName={teamName(r.teamId)} />) : <Empty text={t('requests.none')} />}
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

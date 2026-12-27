import { useState } from 'react';
import { View } from 'react-native';

import { ClubIntro } from '@/components/club-about';
import { openTeam } from '@/components/domain';
import { TextField } from '@/components/form';
import { HeaderBell } from '@/components/header-bell';
import { AddClubPlayerForm } from '@/components/roster';
import { Badge, Button, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClub, useClubAction, useMe, useTeams } from '@/data/queries';
import { myPlayers } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { showError } from '@/lib/confirm';
import { canCoach } from '@/lib/roles';

/** 選單「球隊」：俱樂部名稱與 logo，下方是所有（未封存的）球隊。 */
function TeamsScreen() {
  const { t } = useLang();
  const club = useClub();
  const teams = useTeams();
  const me = useMe();

  if (club.isLoading || teams.isLoading) return <Loading />;
  if (club.error || teams.error) return <ErrorView error={club.error ?? teams.error} onRetry={() => { club.refetch(); teams.refetch(); }} />;

  const mine = new Set(me.data ? myPlayers(me.data).flatMap((p) => p.teamIds) : []);
  const c = club.data!;
  const list = (teams.data ?? []).filter((x) => !x.archived);

  return (
    <Screen onRefresh={() => { club.refetch(); teams.refetch(); }}>
      <HeaderBell />
      <ClubIntro club={c} />

      <Card>
        <SectionHeader title={t('club.ourTeams')} />
        {list.length ? (
          list.map((team, i) => (
            <View key={team.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Badge text={team.shortName ?? logoInitial(team.name)} />}
                title={team.name}
                subtitle={t('team.players', { count: team.playerCount })}
                right={mine.has(team.id) ? <Chip label={t('team.mine')} tone="ok" /> : undefined}
                onPress={() => openTeam(team.id)}
              />
            </View>
          ))
        ) : (
          <Empty text={t('common.comingSoon')} />
        )}
      </Card>

      {canCoach(me.data?.role) ? <><AddTeam /><AddPlayer /></> : null}
    </Screen>
  );
}

/** 管理員與教練新增球員，可以先不分隊，之後讓新帳號連結。 */
function AddPlayer() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  if (!open) return <Button label={t('roster.add')} icon="person-add-outline" variant="secondary" onPress={() => setOpen(true)} />;
  return (
    <Card>
      <AddClubPlayerForm onDone={() => setOpen(false)} />
      <Button label={t('common.cancel')} variant="secondary" onPress={() => setOpen(false)} />
    </Card>
  );
}

/** 管理員與教練新增球隊：只要填隊名。 */
function AddTeam() {
  const { t } = useLang();
  const [name, setName] = useState<string | null>(null);
  const create = useClubAction((repo, n: string) => repo.createTeam(n));
  if (name === null) return <Button label={t('team.add')} icon="add-circle-outline" variant="secondary" onPress={() => setName('')} />;
  const save = async () => {
    try {
      await create.mutateAsync(name);
      setName(null);
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Card>
      <TextField label={t('team.name')} value={name} onChangeText={setName} maxLength={60} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button label={t('common.cancel')} variant="secondary" onPress={() => setName(null)} /></View>
        <View style={{ flex: 1 }}><Button label={t('team.add')} onPress={save} disabled={!name.trim() || create.isPending} /></View>
      </View>
    </Card>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function TeamsRoute() {
  return <RequireRepo fallback={<Loading />}><TeamsScreen /></RequireRepo>;
}

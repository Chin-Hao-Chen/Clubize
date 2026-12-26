import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/form';
import { Avatar, Button, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, Segmented, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, useClubPlayers, useMe, useTeams } from '@/data/queries';
import type { LinkRelation, Player, PlayerName } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { childErrorKey, playerOptions, sameName } from '@/lib/children';
import { logoInitial } from '@/lib/club-logo-initial';
import { showError } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';

/** 連結球員本人（?as=self）或小孩：連結已有的球員要教練核准；新建球員不用核准，但先提示同名的球員。 */
function AddChildScreen() {
  const { t } = useLang();
  const { colors } = useTheme();
  const relation: LinkRelation = useLocalSearchParams<{ as?: string }>().as === 'self' ? 'self' : 'guardian';
  const teams = useTeams();
  const me = useMe();
  const players = useClubPlayers();
  const [mode, setMode] = useState<'pick' | 'create'>('pick');
  const [picked, setPicked] = useState<Player | null>(null);
  const [query, setQuery] = useState('');
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  // 按下「建立球員」後才提示同名；改名字就重來
  const [checked, setChecked] = useState(false);
  const link = useClubAction((repo, playerId: string) => repo.requestPlayerLink(playerId, relation));
  const create = useClubAction((repo, name: PlayerName) => repo.createMyPlayer(name, relation));

  const failed = players.error ?? me.error;
  if (failed) return <ErrorView error={failed} onRetry={() => { players.refetch(); me.refetch(); }} />;
  if (!players.data || !me.data) return <Loading />;

  const options = playerOptions(players.data, me.data, relation, query);
  // 選好後只留那一位，送出按鈕才不會被長名單擠到最下面；再點一次可以重選
  const shown = picked ? options.filter((o) => o.player.id === picked.id) : options;
  const same = sameName(players.data, firstName, lastName);
  const linkedIds = new Set(playerOptions(same, me.data, relation, '').filter((o) => o.linked).map((o) => o.player.id));

  const run = async (f: () => Promise<unknown>) => {
    try {
      await f();
      router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = childErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };
  const createNow = () => run(() => create.mutateAsync({ firstName: firstName.trim(), lastName: lastName.trim() }));
  const playerRow = (p: Player, linked: boolean, onPress?: () => void) => (
    <Row
      left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
      title={`${p.firstName} ${p.lastName}`.trim()}
      subtitle={p.teamIds.map((id) => teams.data?.find((x) => x.id === id)?.name).filter(Boolean).join('、') || t('join.noTeam')}
      onPress={linked ? undefined : onPress}
      chevron={false}
      right={
        linked ? <Chip label={t('addChild.linked')} />
          : picked?.id === p.id ? <Ionicons name="checkmark-circle" size={22} color={colors.accentText} accessibilityLabel={t('common.selected')} /> : undefined
      }
    />
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: t(relation === 'self' ? 'addChild.selfTitle' : 'addChild.title') }} />
      <Card>
        <Segmented<'pick' | 'create'>
          options={[{ key: 'pick', label: t('addChild.pick') }, { key: 'create', label: t('addChild.notListed') }]}
          value={mode}
          onChange={(m) => { setMode(m); setChecked(false); }}
        />
        {mode === 'pick' ? (
          <>
            <TextField label={t('addChild.search')} value={query} onChangeText={(v) => { setQuery(v); setPicked(null); }} maxLength={80} />
            {shown.length ? shown.map(({ player: p, linked }, i) => (
              <View key={p.id}>
                {i > 0 ? <Divider /> : null}
                {playerRow(p, linked, () => setPicked(picked ? null : p))}
              </View>
            )) : <Empty text={t('addChild.noMatch')} />}
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={firstName} onChangeText={(v) => { setFirst(v); setChecked(false); }} maxLength={40} /></View>
              <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={lastName} onChangeText={(v) => { setLast(v); setChecked(false); }} maxLength={40} /></View>
            </View>
            <T variant="small">{t('addChild.createHint')}</T>
          </>
        )}
      </Card>
      {mode === 'pick' ? (
        <Button label={t('addChild.send')} icon="paper-plane-outline" onPress={() => picked && run(() => link.mutateAsync(picked.id))} disabled={!picked || link.isPending} />
      ) : checked && same.length ? (
        <Card>
          <T variant="bodyStrong">{t('addChild.sameName')}</T>
          {same.map((p) => (
            <View key={p.id} style={{ gap: 6 }}>
              {playerRow(p, linkedIds.has(p.id))}
              {linkedIds.has(p.id) ? null : (
                <Button label={t('addChild.useThis')} icon="paper-plane-outline" onPress={() => run(() => link.mutateAsync(p.id))} disabled={link.isPending || create.isPending} />
              )}
            </View>
          ))}
          <Button label={t('addChild.createAnyway')} variant="secondary" onPress={createNow} disabled={link.isPending || create.isPending} />
        </Card>
      ) : (
        <Button
          label={t('addChild.create')}
          icon="person-add-outline"
          onPress={() => (same.length ? setChecked(true) : createNow())}
          disabled={!firstName.trim() || create.isPending}
        />
      )}
    </Screen>
  );
}

export default function AddChildRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <AddChildScreen />
    </RequireRepo>
  );
}

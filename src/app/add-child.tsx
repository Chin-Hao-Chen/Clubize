import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Avatar, Button, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, Segmented, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, useClubPlayers, useMe, useTeams } from '@/data/queries';
import type { ChildPick, LinkRelation } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { childErrorKey, childRequestInput, playerOptions, type ChildForm } from '@/lib/children';
import { logoInitial } from '@/lib/club-logo-initial';
import { showError } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';

/** 連結球員本人（?as=self）或新增小孩：從全俱樂部名單選，名單上沒有就選球隊、輸入名字 → 送給教練核准。 */
function AddChildScreen() {
  const { t } = useLang();
  const { colors } = useTheme();
  const relation: LinkRelation = useLocalSearchParams<{ as?: string }>().as === 'self' ? 'self' : 'guardian';
  const teams = useTeams();
  const me = useMe();
  const players = useClubPlayers();
  const [form, setForm] = useState<ChildForm>({ mode: 'pick', player: null, teamId: null, firstName: '', lastName: '' });
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = useClubAction((repo, v: { teamId: string; pick: ChildPick }) => repo.requestChildLink(v.teamId, v.pick, relation));
  const set = (patch: Partial<ChildForm>) => { setForm((f) => ({ ...f, ...patch })); setError(null); };
  const teamName = (id: string) => teams.data?.find((x) => x.id === id)?.name;
  const options = me.data ? playerOptions(players.data ?? [], me.data, relation, query) : [];
  // 選好後只留那一位，送出按鈕才不會被長名單擠到最下面；再點一次可以重選
  const shown = form.player ? options.filter((o) => o.player.id === form.player?.id) : options;

  const submit = async () => {
    const input = childRequestInput(form);
    if (!input.ok) return setError(t(`addChild.${input.error}`));
    try {
      await send.mutateAsync(input.value);
      router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = childErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };

  const failed = players.error ?? me.error;
  if (failed) return <ErrorView error={failed} onRetry={() => { players.refetch(); me.refetch(); }} />;

  return (
    <Screen>
      <Stack.Screen options={{ title: t(relation === 'self' ? 'addChild.selfTitle' : 'addChild.title') }} />
      <Card>
        <Segmented<ChildForm['mode']>
          options={[{ key: 'pick', label: t('addChild.pick') }, { key: 'type', label: t('addChild.notListed') }]}
          value={form.mode}
          onChange={(mode) => set({ mode })}
        />
        {form.mode === 'pick' ? (
          players.isLoading || me.isLoading ? <Loading /> : (
            <>
              <TextField label={t('addChild.search')} value={query} onChangeText={(v) => { setQuery(v); set({ player: null }); }} maxLength={80} />
              {shown.length ? shown.map(({ player: p, linked }, i) => (
                <View key={p.id}>
                  {i > 0 ? <Divider /> : null}
                  <Row
                    left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
                    title={`${p.firstName} ${p.lastName}`.trim()}
                    subtitle={p.teamIds.map(teamName).filter(Boolean).join('、')}
                    onPress={linked ? undefined : () => set({ player: form.player ? null : p })}
                    chevron={false}
                    right={
                      linked ? <Chip label={t('addChild.linked')} />
                        : form.player?.id === p.id ? <Ionicons name="checkmark-circle" size={22} color={colors.accentText} accessibilityLabel={t('common.selected')} /> : undefined
                    }
                  />
                </View>
              )) : <Empty text={t('addChild.noMatch')} />}
            </>
          )
        ) : (
          <>
            <ChoiceChips
              label={t('addChild.team')}
              options={(teams.data ?? []).map((x) => ({ key: x.id, label: x.name }))}
              value={form.teamId}
              onChange={(k) => set({ teamId: k })}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={form.firstName} onChangeText={(v) => set({ firstName: v })} maxLength={40} /></View>
              <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={form.lastName} onChangeText={(v) => set({ lastName: v })} maxLength={40} /></View>
            </View>
          </>
        )}
      </Card>
      {error ? <T variant="small" color={colors.danger}>{error}</T> : null}
      <Button label={t('addChild.send')} icon="paper-plane-outline" onPress={submit} disabled={send.isPending} />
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

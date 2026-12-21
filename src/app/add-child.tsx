import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, Loading, Screen, Segmented, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, usePlayers, useTeams } from '@/data/queries';
import type { ChildPick } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { childErrorKey, childRequestInput, type ChildForm } from '@/lib/children';
import { showError } from '@/lib/confirm';
import { rosterChoices } from '@/lib/members';
import { useTheme } from '@/theme/ThemeProvider';

/** 家長新增小孩：選球隊 → 從名單選，名單上沒有就輸入名字 → 送給教練核准。 */
function AddChildScreen() {
  const { t } = useLang();
  const { colors } = useTheme();
  const teams = useTeams();
  const [form, setForm] = useState<ChildForm>({ teamId: null, mode: 'pick', playerId: null, firstName: '', lastName: '' });
  const [error, setError] = useState<string | null>(null);
  const players = usePlayers(form.teamId);
  const send = useClubAction((repo, v: { teamId: string; pick: ChildPick }) => repo.requestChildLink(v.teamId, v.pick));
  const set = (patch: Partial<ChildForm>) => { setForm((f) => ({ ...f, ...patch })); setError(null); };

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

  return (
    <Screen>
      <Stack.Screen options={{ title: t('addChild.title') }} />
      <Card>
        <ChoiceChips
          label={t('addChild.team')}
          options={(teams.data ?? []).map((x) => ({ key: x.id, label: x.name }))}
          value={form.teamId}
          onChange={(k) => set({ teamId: k, playerId: null })}
        />
      </Card>
      {form.teamId ? (
        <Card>
          <Segmented<ChildForm['mode']>
            options={[{ key: 'pick', label: t('addChild.pick') }, { key: 'type', label: t('addChild.notListed') }]}
            value={form.mode}
            onChange={(mode) => set({ mode })}
          />
          {form.mode === 'pick' ? (
            players.isLoading ? <Loading /> : (
              <ChoiceChips
                options={rosterChoices(players.data ?? []).map((p) => ({ key: p.id, label: `${p.firstName} ${p.lastName}`.trim() }))}
                value={form.playerId}
                onChange={(k) => set({ playerId: k })}
              />
            )
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><TextField label={t('roster.firstName')} value={form.firstName} onChangeText={(v) => set({ firstName: v })} maxLength={40} /></View>
              <View style={{ flex: 1 }}><TextField label={t('roster.lastName')} value={form.lastName} onChangeText={(v) => set({ lastName: v })} maxLength={40} /></View>
            </View>
          )}
        </Card>
      ) : null}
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

import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/form';
import { Badge, Button, Card, T } from '@/components/ui';
import { useClubAction, useMe, useTeamStaff } from '@/data/queries';
import type { Team } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { showError } from '@/lib/confirm';
import { canEditShortName, parseShortName } from '@/lib/team-short-name';

/** 球隊頁最上方：徽章、隊名、人數；管理員與負責教練可以改縮寫。 */
export function TeamHeader({ team }: { team: Team }) {
  const { t } = useLang();
  const me = useMe();
  const staff = useTeamStaff(team.id);
  const save = useClubAction((repo, v: string | null) => repo.setTeamShortName(team.id, v));
  // null 表示沒有在編輯
  const [draft, setDraft] = useState<string | null>(null);
  const canEdit = canEditShortName(me.data?.role, me.data?.userId, (staff.data ?? []).map((x) => x.userId));
  const parsed = parseShortName(draft ?? '');

  const submit = async () => {
    if (!parsed.ok) return;
    try {
      await save.mutateAsync(parsed.value);
      setDraft(null);
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Badge text={team.shortName ?? logoInitial(team.name)} size={56} />
        <View style={{ flex: 1 }}>
          <T variant="title">{team.name}</T>
          <T variant="small">{t('team.players', { count: team.playerCount })}</T>
        </View>
      </View>
      {!canEdit ? null : draft === null ? (
        <Button label={t('team.editShortName')} icon="create-outline" variant="secondary" onPress={() => setDraft(team.shortName ?? '')} />
      ) : (
        <>
          {/* 不設 maxLength：中文輸入法組字時會暫時超過 3 個字，設了會打不出來 */}
          <TextField
            label={t('team.shortName')}
            value={draft}
            onChangeText={setDraft}
            autoCapitalize="characters"
            hint={t('team.shortNameHint')}
            error={parsed.ok ? null : t('team.shortNameTooLong')}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label={t('common.cancel')} variant="secondary" onPress={() => setDraft(null)} /></View>
            <View style={{ flex: 1 }}><Button label={t('roster.save')} onPress={submit} disabled={!parsed.ok || save.isPending} /></View>
          </View>
        </>
      )}
    </Card>
  );
}

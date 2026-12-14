import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, Empty, Loading, Screen, T } from '@/components/ui';
import { useChildRequestActions, useMe, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { parseSwissDate } from '@/lib/dates';

/** Members (usually parents) ask to add one more child. The child's coaches or a club admin approve it. */
export default function AddChildScreen() {
  const { t, L } = useLang();
  const me = useMe();
  const teams = useTeams();
  const { request } = useChildRequestActions();

  const [teamId, setTeamId] = useState<string | null>(null);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState(me.data?.children[0]?.lastName ?? '');
  const [birth, setBirth] = useState('');
  const [message, setMessage] = useState('');

  if (me.isLoading || teams.isLoading) return <Loading />;
  if (me.data?.access !== 'member') return <Screen><Card><Empty text={t('addChild.membersOnly')} /></Card></Screen>;

  const birthKey = birth.trim() ? parseSwissDate(birth) : null;
  const valid = !!teamId && !!first.trim() && !!last.trim() && (!birth.trim() || !!birthKey);

  const submit = () => {
    if (!valid || !teamId) return;
    request.mutate(
      { teamId, firstName: first.trim(), lastName: last.trim(), birthDate: birthKey, message: message.trim() || null },
      {
        onSuccess: () => router.back(),
        onError: (e) => {
          const m = e.message;
          showError(
            t('common.error'),
            m.includes('already requested') ? t('addChild.alreadyRequested') : m.includes('already your child') ? t('addChild.alreadyChild') : m,
          );
        },
      },
    );
  };

  return (
    <Screen>
      <Card>
        <T variant="small">{t('addChild.intro')}</T>
        <ChoiceChips
          label={t('join.childTeam')}
          options={(teams.data ?? []).map((x) => ({ key: x.id, label: L(x.name) }))}
          value={teamId}
          onChange={setTeamId}
        />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <TextField label={t('join.childFirstName')} value={first} onChangeText={setFirst} autoCapitalize="words" maxLength={60} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label={t('join.childLastName')} value={last} onChangeText={setLast} autoCapitalize="words" maxLength={60} />
          </View>
        </View>
        <TextField
          label={t('join.childBirthDate')}
          value={birth}
          onChangeText={setBirth}
          placeholder={t('form.datePlaceholder')}
          keyboardType="numbers-and-punctuation"
          error={birth.trim() && !birthKey ? t('form.badDate') : null}
          hint={t('join.childBirthHint')}
        />
        <TextField label={t('join.message')} value={message} onChangeText={setMessage} multiline maxLength={500} hint={t('join.messageHint')} />
        <Button label={t('join.send')} onPress={submit} disabled={!valid || request.isPending} />
      </Card>
    </Screen>
  );
}

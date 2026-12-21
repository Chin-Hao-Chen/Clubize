import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, ErrorText, Field, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useClubs } from '@/lib/clubs';
import { supabase } from '@/lib/supabase';

export default function CreateClubScreen() {
  const { t } = useI18n();
  const { refresh, select } = useClubs();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('create_club', { p_name: name.trim() });
    if (e) {
      setBusy(false);
      return setError(e.message);
    }
    await refresh();
    await select(data as string);
    setBusy(false);
    router.dismissAll();
    router.replace('/');
  }

  return (
    <Screen>
      <Card>
        <Field
          label={t('createClub.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('createClub.placeholder')}
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={() => name.trim() && create()}
          autoFocus
        />
        <ErrorText message={error} />
        <Button label={t('createClub.submit')} onPress={create} busy={busy} disabled={!name.trim()} />
      </Card>
    </Screen>
  );
}

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConfirmButton } from '@/components/confirm-button';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { deleteVenue, loadVenue, saveVenue, type Venue } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { useLoad } from '@/lib/use-load';

// 新增或編輯球場（有 id＝編輯），只有管理員進得來
export default function VenueEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useI18n();
  const { current } = useClubs();
  const { data, error } = useLoad(async () => (id ? loadVenue(id) : null), [id]);
  return (
    <>
      <Stack.Screen options={{ title: id ? t('venues.edit') : t('venues.add') }} />
      {!id || data ? (
        <VenueForm clubId={current?.id ?? ''} v={data ?? null} />
      ) : (
        <Screen>
          <ErrorText message={error} />
        </Screen>
      )}
    </>
  );
}

function VenueForm({ clubId, v }: { clubId: string; v: Venue | null }) {
  const { t } = useI18n();
  const [name, setName] = useState(v?.name ?? '');
  const [address, setAddress] = useState(v?.address ?? '');
  const [notes, setNotes] = useState(v?.notes ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: string, f: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await f();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <ErrorText message={error} />
      <Card>
        <Field label={t('venues.name')} value={name} onChangeText={setName} maxLength={80} />
        <Field label={t('venues.address')} value={address} onChangeText={setAddress} maxLength={200} />
        <Field label={t('venues.notes')} value={notes} onChangeText={setNotes} maxLength={300} multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
      </Card>
      <Button
        icon="checkmark"
        label={t('common.save')}
        disabled={!name.trim()}
        busy={busy === 'save'}
        onPress={() => run('save', () => saveVenue(clubId, { id: v?.id, name, address, notes }))}
      />
      {v ? <ConfirmButton label={t('venues.delete')} busy={busy === 'delete'} onConfirm={() => run('delete', () => deleteVenue(v.id))} /> : null}
    </Screen>
  );
}

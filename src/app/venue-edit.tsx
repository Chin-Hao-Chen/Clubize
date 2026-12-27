import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TextField } from '@/components/form';
import { Button, Card, Empty, ErrorView, Loading, Screen } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { deleteVenue, loadVenue, saveVenue, type Venue } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { confirmAction } from '@/lib/confirm';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';
import { useSaveAndBack } from '@/lib/use-save-and-back';

/** 新增或編輯球場（有 id 是編輯），只有管理員能用。 */
function VenueEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t2 } = useLang();
  const { current } = useClubs();
  const { data, error, reload } = useLoad(async () => (id ? loadVenue(id) : null), [id]);
  const title = <Stack.Screen options={{ title: t2(id ? 'venues.edit' : 'venues.add') }} />;
  if (!current || !canManage(current.role)) return <Screen>{title}<Empty text={t2('errors.notAdmin')} /></Screen>;
  if (error) return <>{title}<ErrorView error={error} onRetry={reload} /></>;
  if (id && !data) return <>{title}<Loading /></>;
  return <>{title}<VenueForm clubId={current.id} venue={data} /></>;
}

function VenueForm({ clubId, venue }: { clubId: string; venue: Venue | null }) {
  const { t, t2 } = useLang();
  const { run, busy } = useSaveAndBack();
  const [name, setName] = useState(venue?.name ?? '');
  const [address, setAddress] = useState(venue?.address ?? '');
  const [notes, setNotes] = useState(venue?.notes ?? '');
  const askDelete = async (v: Venue) => {
    if (await confirmAction(t2('venues.delete'), v.name, t2('venues.delete'), t('common.cancel'))) await run(() => deleteVenue(v.id));
  };
  return (
    <Screen>
      <Card>
        <TextField label={t2('venues.name')} value={name} onChangeText={setName} maxLength={80} />
        <TextField label={t2('venues.address')} value={address} onChangeText={setAddress} maxLength={200} />
        <TextField label={t2('venues.notes')} value={notes} onChangeText={setNotes} maxLength={300} multiline />
      </Card>
      <Button icon="checkmark" label={t2('common.save')} disabled={busy || !name.trim()} onPress={() => run(() => saveVenue(clubId, { id: venue?.id, name, address, notes }))} />
      {venue ? <Button variant="danger" icon="trash-outline" label={t2('venues.delete')} disabled={busy} onPress={() => askDelete(venue)} /> : null}
    </Screen>
  );
}

export default function VenueEditRoute() {
  return <RequireRepo fallback={<Loading />}><VenueEditScreen /></RequireRepo>;
}

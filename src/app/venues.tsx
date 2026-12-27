import { router } from 'expo-router';
import { Linking, Platform, View } from 'react-native';

import { Button, Card, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { mapUrl } from '@/lib/club-info';
import { loadVenues } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

/** 選單「球場資訊」：名稱、地址、備註，點地圖導航；管理員可新增與編輯。 */
export default function VenuesScreen() {
  const { t2 } = useLang();
  const { current } = useClubs();
  const clubId = current?.id;
  const admin = canManage(current?.role);
  const { data, error, reload } = useLoad(async () => (clubId ? loadVenues(clubId) : null), [clubId]);

  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Screen onRefresh={reload}>
      {data.length ? null : <Card><Empty text={t2('venues.none')} /></Card>}
      {data.map((v) => (
        <Card key={v.id}>
          <T variant="heading">{v.name}</T>
          {v.address ? <T>{v.address}</T> : null}
          {v.notes ? <T variant="small">{v.notes}</T> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <View style={{ flexGrow: 1 }}>
              <Button variant="secondary" icon="navigate-outline" label={t2('venues.openMap')} onPress={() => Linking.openURL(mapUrl(v, Platform.OS)).catch(() => {})} />
            </View>
            {admin ? (
              <View style={{ flexGrow: 1 }}>
                <Button variant="secondary" icon="create-outline" label={t2('venues.edit')} onPress={() => router.push({ pathname: '/venue-edit', params: { id: v.id } })} />
              </View>
            ) : null}
          </View>
        </Card>
      ))}
      {admin ? <Button icon="add" label={t2('venues.add')} onPress={() => router.push('/venue-edit')} /> : null}
    </Screen>
  );
}

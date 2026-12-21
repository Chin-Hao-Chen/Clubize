import { router } from 'expo-router';
import { Linking, Platform, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, ErrorText, Row, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { mapUrl } from '@/lib/club-info';
import { loadVenues } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

// 選單「球場資訊」：名稱、地址、備註，點地圖導航；管理員可新增與編輯
export default function VenuesScreen() {
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const admin = canManage(current?.role);
  const { data, error } = useLoad(() => loadVenues(clubId), [clubId]);

  return (
    <Screen>
      <ErrorText message={error} />
      {data && !data.length ? <EmptyState icon="location-outline" text={t('venues.none')} /> : null}
      {data?.map((v) => (
        <Card key={v.id}>
          <ThemedText type="headline">{v.name}</ThemedText>
          {v.address ? <ThemedText themeColor="textSecondary">{v.address}</ThemedText> : null}
          {v.notes ? <ThemedText type="small">{v.notes}</ThemedText> : null}
          <Row>
            <View style={{ flex: 1 }}>
              <Button compact variant="secondary" icon="navigate-outline" label={t('venues.openMap')} onPress={() => Linking.openURL(mapUrl(v, Platform.OS)).catch(() => {})} />
            </View>
            {admin ? (
              <Button compact variant="ghost" icon="create-outline" label={t('venues.edit')} onPress={() => router.push({ pathname: '/venue-edit', params: { id: v.id } })} />
            ) : null}
          </Row>
        </Card>
      ))}
      {admin ? <Button variant="secondary" icon="add" label={t('venues.add')} onPress={() => router.push('/venue-edit')} /> : null}
    </Screen>
  );
}

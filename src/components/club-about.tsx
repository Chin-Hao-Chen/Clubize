import { View } from 'react-native';

import { ClubCircle } from '@/components/club-mark';
import { Card, T } from '@/components/ui';
import type { Club } from '@/data/types';
import { useLang } from '@/i18n/useLang';

/** 「球隊」分頁最上方：logo、名稱與簡介；沒填簡介就只有 logo 和名稱。 */
export function ClubIntro({ club }: { club: Pick<Club, 'name' | 'logoUrl' | 'description'> }) {
  const { t } = useLang();
  const about = club.description?.trim();
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ClubCircle name={club.name} url={club.logoUrl} size={76} rowSize={56} />
        <View style={{ flex: 1, gap: 2 }}>
          {about ? <T variant="small">{t('club.overview')}</T> : null}
          <T variant="title">{club.name}</T>
        </View>
      </View>
      {about ? <T>{about}</T> : null}
    </Card>
  );
}

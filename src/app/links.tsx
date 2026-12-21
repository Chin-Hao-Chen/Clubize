import { router } from 'expo-router';
import { Linking } from 'react-native';

import { Button, EmptyState, ErrorText, Icon, IconTile, ListItem, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { linkIcon } from '@/lib/club-info';
import { loadLinks } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';

// 選單「官方帳號」：點了開啟 App 或網頁；管理員可新增與編輯
export default function LinksScreen() {
  const { t } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? '';
  const admin = canManage(current?.role);
  const { data, error } = useLoad(() => loadLinks(clubId), [clubId]);

  return (
    <Screen>
      <ErrorText message={error} />
      {data && !data.length ? <EmptyState icon="share-social-outline" text={t('clubLinks.none')} /> : null}
      {data?.map((l) => (
        <ListItem
          key={l.id}
          leading={<IconTile name={linkIcon(l.kind)} />}
          title={l.kind === 'other' ? (l.label ?? '') : t(`clubLinks.kind.${l.kind}`)}
          subtitle={l.url.replace(/^https:\/\//, '')}
          onPress={() => Linking.openURL(l.url).catch(() => {})}
          trailingAction={admin}
          trailing={
            admin ? (
              <Button compact variant="ghost" icon="create-outline" label={t('clubLinks.edit')} onPress={() => router.push({ pathname: '/link-edit', params: { id: l.id } })} />
            ) : (
              <Icon name="open-outline" size={18} />
            )
          }
        />
      ))}
      {admin ? <Button variant="secondary" icon="add" label={t('clubLinks.add')} onPress={() => router.push('/link-edit')} /> : null}
    </Screen>
  );
}

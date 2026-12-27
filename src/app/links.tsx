import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { Button, Card, Divider, Empty, ErrorView, Loading, Row, Screen } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { linkIcon } from '@/lib/club-info';
import { loadLinks } from '@/lib/club-info-data';
import { useClubs } from '@/lib/clubs';
import { canManage } from '@/lib/roles';
import { useLoad } from '@/lib/use-load';
import { useTheme } from '@/theme/ThemeProvider';

/** 選單「官方帳號」：點了開啟 App 或網頁；管理員可新增與編輯。 */
export default function LinksScreen() {
  const { colors } = useTheme();
  const { t2 } = useLang();
  const { current } = useClubs();
  const clubId = current?.id;
  const admin = canManage(current?.role);
  const { data, error, reload } = useLoad(async () => (clubId ? loadLinks(clubId) : null), [clubId]);

  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <Screen onRefresh={reload}>
      <Card>
        {data.length ? null : <Empty text={t2('clubLinks.none')} />}
        {data.map((l, i) => (
          <View key={l.id} style={{ gap: 8 }}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Ionicons name={linkIcon(l.kind)} size={24} color={colors.accentText} />}
              title={l.kind === 'other' ? (l.label ?? '') : t2(`clubLinks.kind.${l.kind}`)}
              subtitle={l.url.replace(/^https:\/\//, '')}
              right={<Ionicons name="open-outline" size={18} color={colors.muted} />}
              chevron={false}
              onPress={() => Linking.openURL(l.url).catch(() => {})}
            />
            {admin ? (
              <Button variant="secondary" icon="create-outline" label={t2('clubLinks.edit')} onPress={() => router.push({ pathname: '/link-edit', params: { id: l.id } })} />
            ) : null}
          </View>
        ))}
      </Card>
      {admin ? <Button icon="add" label={t2('clubLinks.add')} onPress={() => router.push('/link-edit')} /> : null}
    </Screen>
  );
}

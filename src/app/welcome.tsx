import { router } from 'expo-router';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, IconTile, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';

// 還沒有俱樂部：建立或加入
export default function WelcomeScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('welcome.title')} subtitle={t('welcome.intro')} tab>
      <Card>
        <IconTile name="add-circle" />
        <ThemedText type="subtitle">{t('welcome.create')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('welcome.createHint')}</ThemedText>
        <Button label={t('welcome.create')} onPress={() => router.push('/create-club')} />
      </Card>
      <Card>
        <IconTile name="enter" tone="success" />
        <ThemedText type="subtitle">{t('welcome.join')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('welcome.joinHint')}</ThemedText>
        <Button label={t('welcome.join')} variant="secondary" onPress={() => router.push('/join')} />
      </Card>
    </Screen>
  );
}

import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { roleKey } from '@/lib/roles';

export default function HomeScreen() {
  const { t } = useI18n();
  const { profile } = useAuth();
  const { current } = useClubs();
  return (
    <Screen title={current?.name ?? t('common.appName')} tab>
      <Card>
        <ThemedText type="subtitle">{t('home.hello', { name: profile?.display_name ?? '' })}</ThemedText>
        {current ? <ThemedText themeColor="textSecondary">{t('home.yourRole', { role: t(roleKey(current.role)) })}</ThemedText> : null}
        <ThemedText themeColor="textSecondary">{t('home.nextSteps')}</ThemedText>
      </Card>
    </Screen>
  );
}

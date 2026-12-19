import { EmptyState, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';

// 第 2、3 階段才會有內容
export default function Placeholder() {
  const { t } = useI18n();
  return (
    <Screen title={t('tabs.games')} tab>
      <EmptyState icon="baseball-outline" text={t('common.comingSoon')} />
    </Screen>
  );
}

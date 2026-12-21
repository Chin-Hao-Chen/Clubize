import { Card, Empty, Screen } from '@/components/ui';
import { useLang } from '@/i18n/useLang';

/** 比賽分頁：記分在第 3 批接上，先放空狀態。 */
export default function GamesScreen() {
  const { t2 } = useLang();
  return (
    <Screen>
      <Card>
        <Empty text={t2('common.comingSoon')} />
      </Card>
    </Screen>
  );
}

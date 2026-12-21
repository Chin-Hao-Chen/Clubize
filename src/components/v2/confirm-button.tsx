import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';

// 草野球式二次確認：第一次按變成「再按一次確認」，3 秒內再按才執行
export function ConfirmButton({ label, onConfirm, busy, compact }: { label: string; onConfirm: () => void; busy?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function press() {
    if (armed) {
      setArmed(false);
      if (timer.current) clearTimeout(timer.current);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), 3000);
  }

  return <Button label={armed ? t('common.confirmAgain') : label} variant="danger" onPress={press} busy={busy} compact={compact} />;
}

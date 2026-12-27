import { router } from 'expo-router';

import { useClubAction } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';

/** 編輯頁的儲存與刪除：成功後更新快取並回上一頁，失敗時顯示原因並留在原頁。 */
export function useSaveAndBack() {
  const { t } = useLang();
  const action = useClubAction((_repo, f: () => Promise<unknown>) => f());
  const run = async (f: () => Promise<unknown>) => {
    try {
      await action.mutateAsync(f);
      router.back();
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };
  return { run, busy: action.isPending };
}

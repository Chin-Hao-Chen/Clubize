import { useRepo } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { deleteMyAccount } from '@/lib/push';
import { supabase } from '@/lib/supabase';

/**
 * Asks, then deletes the signed-in account. Reachable from every signed-in screen,
 * including before a club has accepted the user (App Store rule 5.1.1(v)).
 */
export function useDeleteAccount() {
  const repo = useRepo();
  const { t } = useLang();
  return async () => {
    if (repo.mode === 'demo' || !supabase) {
      showError(t('me.deleteAccount'), t('me.deleteDemo'));
      return;
    }
    if (!(await confirmAction(t('me.deleteTitle'), t('me.deleteBody'), t('me.deleteConfirm'), t('common.cancel')))) return;
    try {
      await deleteMyAccount();
    } catch (e) {
      showError(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };
}

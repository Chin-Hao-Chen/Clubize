import { useDataState, type DataState } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { deleteMyAccount } from '@/lib/push';
import { supabase } from '@/lib/supabase';

/** Whether there is a real account to delete (not the built-in demo club). */
export function hasRealAccount(state: DataState, supabaseConfigured: boolean): boolean {
  if (!supabaseConfigured) return false;
  return !(state.status === 'ready' && state.repo.mode === 'demo');
}

/**
 * Asks, then deletes the signed-in account. Reachable from every signed-in screen,
 * including the join form and the waiting screen before a club has accepted the user
 * (App Store rule 5.1.1(v)), so it must not need a club repository.
 */
export function useDeleteAccount() {
  const state = useDataState();
  const { t } = useLang();
  return async () => {
    if (!hasRealAccount(state, !!supabase)) {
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

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { useDeleteAccount } from '@/components/useDeleteAccount';
import { useDataActions, type ClubAccess } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { signOut } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

/** Join request sent: the club still has to approve it. */
export function Pending({ club }: { club: ClubAccess }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const { refresh } = useDataActions();
  const [busy, setBusy] = useState(false);
  const deleteAccount = useDeleteAccount();

  const cancel = async () => {
    if (!supabase || !club.requestId) return;
    setBusy(true);
    const { error } = await supabase.rpc('cancel_join_request', { p_request: club.requestId });
    setBusy(false);
    if (error) showError(t('common.error'), error.message);
    else refresh();
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <Card style={{ width: '100%', maxWidth: 460, alignItems: 'center' }}>
        <Ionicons name="hourglass-outline" size={40} color={colors.accentText} />
        <T variant="title" style={{ textAlign: 'center' }}>{t('pending.title')}</T>
        <T style={{ textAlign: 'center' }}>
          {t('pending.body', { club: club.clubName, role: club.requestRole ? t(`roles.${club.requestRole}`) : '' })}
        </T>
        <T variant="small" style={{ textAlign: 'center' }}>
          {club.requestRole === 'staff' ? t('pending.byAdmin') : t('pending.byCoach')}
        </T>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}>
          <Button label={t('pending.checkAgain')} icon="refresh" onPress={refresh} />
          <Button label={t('pending.cancel')} variant="secondary" onPress={cancel} disabled={busy} />
          {supabase ? <Button label={t('me.signOut')} variant="secondary" onPress={signOut} /> : null}
          {supabase ? <Button label={t('me.deleteAccount')} variant="secondary" icon="trash-outline" onPress={deleteAccount} /> : null}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
});

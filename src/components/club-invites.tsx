import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Divider, Row, SectionHeader, T } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { confirmAction, showError } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

type Invite = { code: string; expires_at: string };

/** 成員頁的「邀請成員」（只有管理員）：產生邀請碼（加入後一律是成員）、列出還有效的邀請並可撤銷。 */
export function ClubInvites({ clubId }: { clubId: string }) {
  const { t, t2, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const { data, reload } = useLoad(
    () =>
      must<Invite[]>(
        supabase
          .from('invites')
          .select('code, expires_at')
          .eq('club_id', clubId)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      ),
    [clubId],
  );
  const date = (iso: string) => new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short' });

  const create = async () => {
    setBusy(true);
    const { data: inv, error } = await supabase.rpc('create_invite', { p_club_id: clubId });
    setBusy(false);
    if (error) return showError(t('common.error'), error.message);
    await reload();
    router.push({ pathname: '/invite/[code]', params: { code: (inv as Invite).code } });
  };

  const revoke = async (code: string) => {
    if (!(await confirmAction(t2('club.revoke'), code, t2('club.revoke'), t('common.cancel')))) return;
    const { error } = await supabase.rpc('revoke_invite', { p_code: code });
    if (error) return showError(t('common.error'), error.message);
    await reload();
  };

  return (
    <Card>
      <SectionHeader title={t2('club.invite')} />
      <T variant="small">{t2('club.inviteHint')}</T>
      <Button label={t2('club.createInvite')} icon="qr-code-outline" onPress={create} disabled={busy} />
      <Divider />
      <T variant="smallStrong">{t2('club.activeInvites')}</T>
      {data?.length ? (
        data.map((inv) => (
          <View key={inv.code} style={{ gap: 6 }}>
            <Row
              title={inv.code}
              subtitle={t2('club.expires', { date: date(inv.expires_at) })}
              onPress={() => router.push({ pathname: '/invite/[code]', params: { code: inv.code } })}
            />
            <Button label={t2('club.revoke')} variant="secondary" onPress={() => revoke(inv.code)} />
          </View>
        ))
      ) : (
        <T variant="small">{t2('club.noInvites')}</T>
      )}
    </Card>
  );
}

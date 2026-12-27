import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { ConfirmButton } from '@/components/v2/confirm-button';
import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, EmptyState, ErrorText, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useClubs } from '@/lib/clubs';
import { inviteStatus, joinUrl } from '@/lib/invite-code';
import { canManage, roleKey, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { must, useLoad } from '@/lib/use-load';

// 顯示邀請碼與 QR code，可以分享
export default function InviteScreen() {
  const { t, locale } = useI18n();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { current } = useClubs();
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const { data, error, reload } = useLoad(
    // 讀不到時回傳 false：null 代表還在載入
    async () =>
      (await must<{ code: string; role: Role; expires_at: string; revoked_at: string | null } | null>(
        supabase.from('invites').select('code, role, expires_at, revoked_at').eq('code', code).maybeSingle(),
      )) ?? false,
    [code],
  );

  async function revoke() {
    setRevoking(true);
    setRevokeError(null);
    const { error: e } = await supabase.rpc('revoke_invite', { p_code: code });
    setRevoking(false);
    if (e) return setRevokeError(e.message);
    await reload();
    if (router.canGoBack()) router.back();
  }

  if (error) return <Screen><ErrorText message={error} /></Screen>;
  if (data === null) return <Screen><EmptyState icon="hourglass-outline" text={t('common.loading')} /></Screen>;
  if (!data) return <Screen><EmptyState icon="close-circle-outline" text={t('invite.notFound')} /></Screen>;

  const status = inviteStatus(data);
  if (status !== 'active') return <Screen><EmptyState icon="close-circle-outline" text={t(status === 'revoked' ? 'invite.revoked' : 'invite.expired')} /></Screen>;

  const url = joinUrl(data.code);
  const until = new Date(data.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {t('invite.intro')}
        </ThemedText>
        <ThemedText type="title" style={{ letterSpacing: 6 }} selectable>
          {data.code}
        </ThemedText>
        <View style={{ padding: 16, backgroundColor: '#FFFFFF', borderRadius: 12 }}>
          <QRCode value={url} size={220} />
        </View>
        <ThemedText type="smallBold">{t('invite.role', { role: t(roleKey(data.role)) })}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('invite.expires', { date: until })}
        </ThemedText>
        <Button
          icon="share-outline"
          label={t('invite.share')}
          onPress={() => Share.share({ message: t('invite.shareText', { club: current?.name ?? '', code: data.code, url }) })}
        />
        {canManage(current?.role) ? <ConfirmButton label={t('invite.revoke')} busy={revoking} onConfirm={revoke} /> : null}
        <ErrorText message={revokeError} />
      </Card>
    </Screen>
  );
}

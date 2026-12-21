import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useClubs } from '@/lib/clubs';
import { normalizeCode, parseJoinPayload } from '@/lib/invite-code';
import { supabase } from '@/lib/supabase';

// 用邀請碼加入俱樂部；邀請連結 clubize://join?code=… 與掃描 QR code 也會帶著邀請碼開到這頁
export default function JoinScreen() {
  const { t } = useI18n();
  const { code: fromLink } = useLocalSearchParams<{ code?: string }>();
  const { refresh, select } = useClubs();
  const [input, setInput] = useState(fromLink ? (parseJoinPayload(fromLink) ?? fromLink) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const code = normalizeCode(input);

  async function join() {
    if (!code) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('join_club', { p_code: code });
    if (e || !data) {
      setBusy(false);
      // 邀請碼無效時資料庫回傳 null
      return setError(e ? e.message : 'errors.inviteInvalid');
    }
    try {
      await refresh();
      await select(data as string);
    } finally {
      setBusy(false);
    }
    router.dismissAll();
    router.replace('/');
  }

  return (
    <Screen>
      <Card>
        <ThemedText themeColor="textSecondary">{t('join.intro')}</ThemedText>
        <Field
          label={t('join.code')}
          value={input}
          onChangeText={(v) => {
            setInput(v);
            setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={9}
          placeholder="AB3K9X"
          style={{ fontSize: 26, letterSpacing: 6, textAlign: 'center' }}
          returnKeyType="go"
          onSubmitEditing={join}
          autoFocus={!fromLink}
        />
        {input.trim() && !code ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('join.codeHint')}
          </ThemedText>
        ) : null}
        <ErrorText message={error} />
        <Button label={t('join.submit')} onPress={join} busy={busy} disabled={!code} />
        <Button icon="qr-code" label={t('join.scan')} variant="secondary" onPress={() => router.push('/scan')} />
      </Card>
    </Screen>
  );
}

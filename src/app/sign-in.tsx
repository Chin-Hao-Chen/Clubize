import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { authRedirectUrl, signInWithPastedLink } from '@/lib/auth-link';
import { friendlyError } from '@/lib/errors';
import { signInWithGoogle } from '@/lib/oauth';
import { supabase } from '@/lib/supabase';

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

// 登入成功後由 _layout 帶回原本要去的頁面（例如邀請連結）。
// 登入：輸入 Email → 收 6 位數驗證碼並輸入（或點信裡的連結）。第一次使用會自動建立帳號。
export default function SignInScreen() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pasted, setPasted] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode() {
    const address = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl },
    });
    setBusy(false);
    if (e) return setError(friendlyError(e));
    setSentTo(address);
    setCode('');
    setWait(RESEND_SECONDS);
  }

  async function verify(token: string) {
    if (!sentTo || busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ email: sentTo, token, type: 'email' });
    setBusy(false);
    if (e) setError(friendlyError(e));
  }

  // 信裡沒有驗證碼、連結又無法跳回 App 時，可以把連結貼進來登入
  async function usePastedLink() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await signInWithPastedLink(pasted))) setError(t('signIn.notALink'));
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  function onCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) verify(digits);
  }

  if (sentTo) {
    return (
      <Screen standalone>
        <Card>
          <IconTile name="mail-open" tone="success" />
          <ThemedText type="subtitle">{t('signIn.title')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('signIn.sentTo', { email: sentTo })}</ThemedText>
          <Field
            label={t('signIn.code')}
            value={code}
            onChangeText={onCodeChange}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={CODE_LENGTH}
            placeholder={'0'.repeat(CODE_LENGTH)}
            style={{ fontSize: 28, letterSpacing: 10, textAlign: 'center', fontVariant: ['tabular-nums'] }}
            autoFocus
          />
          <ErrorText message={error} />
          <Button icon="log-in-outline" label={t('signIn.verify')} onPress={() => verify(code)} busy={busy} disabled={code.length !== CODE_LENGTH} />
          {Platform.OS === 'ios' ? (
            <Button icon="mail" label={t('signIn.openMail')} variant="secondary" onPress={() => Linking.openURL('message://').catch(() => {})} />
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {t('signIn.linkHint')}
          </ThemedText>
          <Field
            label={t('signIn.pasteLink')}
            value={pasted}
            onChangeText={setPasted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://…"
          />
          <Button icon="link" label={t('signIn.useLink')} variant="secondary" onPress={usePastedLink} busy={busy} disabled={!pasted.trim()} />
          <Button
            icon="refresh"
            label={wait > 0 ? t('signIn.resendIn', { n: wait }) : t('signIn.resend')}
            variant="ghost"
            disabled={wait > 0 || busy}
            onPress={sendCode}
          />
          <Button
            label={t('signIn.otherEmail')}
            variant="ghost"
            onPress={() => {
              setSentTo(null);
              setCode('');
              setError(null);
            }}
          />
        </Card>
      </Screen>
    );
  }

  const validEmail = /\S+@\S+\.\S+/.test(email);
  return (
    <Screen standalone>
      <Card>
        <IconTile name="baseball" />
        <ThemedText type="subtitle">{t('signIn.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('signIn.intro')}</ThemedText>
        <Field
          label={t('signIn.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => validEmail && sendCode()}
          placeholder={t('signIn.emailPlaceholder')}
          autoFocus
        />
        <ErrorText message={error} />
        <Button icon="paper-plane" label={t('signIn.sendCode')} onPress={sendCode} busy={busy} disabled={!validEmail} />
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {t('signIn.or')}
        </ThemedText>
        <Button icon="logo-google" label={t('signIn.google')} variant="secondary" onPress={google} disabled={busy} />
      </Card>
    </Screen>
  );
}

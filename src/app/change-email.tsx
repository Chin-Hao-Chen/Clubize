import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { changeEmail, emailProblem } from '@/lib/password-auth';

// 從帳號頁更換 Email：寄出確認信，點了信裡的連結才生效
export default function ChangeEmailScreen() {
  const { t } = useI18n();
  const { session } = useAuth();
  // 送出後帳號資料可能更新，畫面上的舊 Email 以進來時為準
  const [current] = useState(session?.user.email ?? '');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const problem = emailProblem(email, current);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await changeEmail(email);
      setSentTo(email.trim().toLowerCase());
    } catch (e) {
      const key = friendlyError(e as Error);
      setError(key === 'errors.alreadyRegistered' ? 'errors.emailTaken' : key);
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <Screen>
        <Card>
          <ThemedText type="subtitle">{t('me.emailSentTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('me.emailSentBody', { email: sentTo, old: current })}</ThemedText>
          <Button icon="checkmark" label={t('me.done')} onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <ThemedText themeColor="textSecondary">{t('me.changeEmailHint', { email: current })}</ThemedText>
        <Field
          label={t('me.newEmail')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          placeholder={t('signIn.emailPlaceholder')}
          returnKeyType="send"
          onSubmitEditing={send}
          autoFocus
        />
        <ErrorText message={error} />
        <Button icon="mail" label={t('me.sendEmailLink')} onPress={send} busy={busy} disabled={!email.trim()} />
      </Card>
    </Screen>
  );
}

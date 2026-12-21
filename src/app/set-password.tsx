import { useState } from 'react';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useAuth } from '@/lib/auth';
import { finishRecovery } from '@/lib/auth-link';
import { friendlyError } from '@/lib/errors';
import { passwordProblem, setNewPassword } from '@/lib/password-auth';

// 點了重設密碼信的連結後來到這裡：設定新密碼，完成後由 _layout 帶回原本要去的頁面
export default function SetPasswordScreen() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await setNewPassword(password);
      finishRecovery();
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen standalone>
      <Card>
        <IconTile name="key" />
        <ThemedText type="subtitle">{t('signIn.setPasswordTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('signIn.setPasswordIntro')}</ThemedText>
        <Field
          label={t('signIn.newPassword')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder={t('signIn.passwordPlaceholder')}
          autoFocus
        />
        <Field
          label={t('signIn.confirmPassword')}
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <ErrorText message={error} />
        <Button icon="checkmark" label={t('signIn.savePassword')} onPress={save} busy={busy} disabled={!password || !confirm} />
        <Button
          label={t('signIn.cancelReset')}
          variant="ghost"
          onPress={() => {
            finishRecovery();
            signOut();
          }}
        />
      </Card>
    </Screen>
  );
}

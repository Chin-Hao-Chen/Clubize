import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, ErrorText, Field, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { friendlyError } from '@/lib/errors';
import { passwordProblem, setNewPassword } from '@/lib/password-auth';

// 從「我」分頁修改密碼（只有用 email 登入的人會看到入口）
export default function ChangePasswordScreen() {
  const { t } = useI18n();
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
      Alert.alert(t('me.passwordChanged'));
      router.back();
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card>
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
      </Card>
    </Screen>
  );
}

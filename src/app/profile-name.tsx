import { useState } from 'react';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useAuth } from '@/lib/auth';

// 第一次登入：輸入其他成員會看到的名稱
export default function ProfileNameScreen() {
  const { t } = useI18n();
  const { saveName } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      // 存好後由 _layout 帶回原本要去的頁面
      await saveName(name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen standalone>
      <Card>
        <IconTile name="person" />
        <ThemedText type="subtitle">{t('profileName.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('profileName.intro')}</ThemedText>
        <Field
          label={t('profileName.label')}
          value={name}
          onChangeText={setName}
          placeholder={t('profileName.placeholder')}
          autoComplete="name"
          textContentType="name"
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={() => name.trim() && save()}
          autoFocus
        />
        <ErrorText message={error} />
        <Button label={t('common.continue')} onPress={save} busy={busy} disabled={!name.trim()} />
      </Card>
    </Screen>
  );
}

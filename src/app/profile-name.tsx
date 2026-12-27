import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Field, IconTile, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useAuth } from '@/lib/auth';

// 第一次登入：輸入其他成員會看到的名稱
export default function ProfileNameScreen() {
  const { t } = useI18n();
  const { saveName } = useAuth();
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      // 存好後由 _layout 帶回原本要去的頁面
      await saveName({ firstName: firstName.trim(), lastName: lastName.trim() });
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
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label={t('profileName.firstName')}
              value={firstName}
              onChangeText={setFirst}
              autoComplete="given-name"
              textContentType="givenName"
              maxLength={40}
              autoFocus
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label={t('profileName.lastName')}
              value={lastName}
              onChangeText={setLast}
              autoComplete="family-name"
              textContentType="familyName"
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={() => firstName.trim() && save()}
            />
          </View>
        </View>
        <ErrorText message={error} />
        <Button label={t('common.continue')} onPress={save} busy={busy} disabled={!firstName.trim()} />
      </Card>
    </Screen>
  );
}

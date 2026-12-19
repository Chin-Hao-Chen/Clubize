import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Screen } from '@/components/ui';
import { useI18n } from '@/i18n';
import { createSessionFromUrl } from '@/lib/auth-link';

// 點了信裡的登入連結後回到這裡完成登入
export default function AuthCallbackScreen() {
  const { t } = useI18n();
  const url = Linking.useLinkingURL();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) return;
    createSessionFromUrl(url)
      // 成功後由 _layout 帶回原本要去的頁面
      .then((ok) => {
        if (!ok) setFailed(true);
      })
      .catch(() => setFailed(true));
  }, [url]);

  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        {failed ? (
          <>
            <ErrorText message={t('signIn.linkFailed')} />
            <Button label={t('signIn.backToSignIn')} onPress={() => router.replace('/sign-in')} />
          </>
        ) : (
          <>
            <ActivityIndicator />
            <ThemedText themeColor="textSecondary">{t('signIn.signingIn')}</ThemedText>
          </>
        )}
      </Card>
    </Screen>
  );
}

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { useAuthLinkStatus } from '@/lib/auth-link';

// 等太久還沒登入就讓使用者回登入頁
const TIMEOUT_MS = 15000;

// 點了信裡的登入連結後回到這裡。連結由 App 最外層處理（useAuthLinkListener），
// 成功後由 _layout 帶回原本要去的頁面。
export default function AuthCallbackScreen() {
  const { t } = useI18n();
  const status = useAuthLinkStatus();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), TIMEOUT_MS);
    return () => clearTimeout(id);
  }, []);

  const failed = status === 'failed' || (timedOut && status !== 'working');

  return (
    <Screen standalone>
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

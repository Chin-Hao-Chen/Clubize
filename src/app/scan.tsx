import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/v2/themed-text';
import { Button, Card, ErrorText, Screen } from '@/components/v2/ui';
import { useI18n } from '@/i18n/v2';
import { parseJoinPayload } from '@/lib/invite-code';

// 用 App 內的相機掃俱樂部邀請 QR code
export default function ScanScreen() {
  const { t } = useI18n();
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  function onScanned(data: string) {
    if (handled.current) return;
    const code = parseJoinPayload(data);
    if (!code) return setError(t('scan.notInvite'));
    handled.current = true;
    router.replace({ pathname: '/join', params: { code } });
  }

  if (!permission?.granted) {
    return (
      <Screen>
        <Card>
          <ThemedText>{t('scan.needPermission')}</ThemedText>
          {permission?.canAskAgain !== false ? <Button icon="camera" label={t('scan.allow')} onPress={requestPermission} /> : null}
          <Button label={t('scan.typeInstead')} variant="secondary" onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }

  return (
    <View style={styles.fill}>
      <CameraView style={styles.fill} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => onScanned(data)} />
      <View style={styles.overlay}>
        <Card>
          <ThemedText>{t('scan.hint')}</ThemedText>
          <ErrorText message={error} />
          <Button label={t('scan.typeInstead')} variant="secondary" onPress={() => router.back()} />
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { position: 'absolute', left: 16, right: 16, bottom: 40 },
});

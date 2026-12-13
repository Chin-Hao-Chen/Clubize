import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { Card, Screen, T } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { useTheme } from '@/theme/ThemeProvider';

/** Products only live in this tab. The shop (Stripe incl. TWINT) arrives in phase 2. */
export default function ShopScreen() {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <Screen>
      <Card style={{ alignItems: 'center', paddingVertical: 40 }}>
        <View style={{ backgroundColor: colors.line2, borderRadius: 999, padding: 16 }}>
          <Ionicons name="bag-handle-outline" size={36} color={colors.muted} />
        </View>
        <T variant="heading" style={{ textAlign: 'center' }}>{t('shop.title')}</T>
        <T variant="small" style={{ textAlign: 'center' }}>{t('shop.body')}</T>
      </Card>
    </Screen>
  );
}

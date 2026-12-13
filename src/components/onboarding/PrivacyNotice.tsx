import { View } from 'react-native';

import { T } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { PRIVACY_VERSION } from '@/lib/privacy';

const SECTIONS = ['who', 'what', 'why', 'where', 'minors', 'rights'] as const;

/**
 * Short privacy notice under the Swiss Federal Act on Data Protection (nDSG).
 * A template: the club must check it and add its contact details before launch.
 */
export function PrivacyNotice({ clubName }: { clubName: string }) {
  const { t } = useLang();
  return (
    <View style={{ gap: 10 }}>
      {SECTIONS.map((s) => (
        <View key={s} style={{ gap: 2 }}>
          <T variant="smallStrong">{t(`privacy.${s}Title`)}</T>
          <T variant="small">{t(`privacy.${s}`, { club: clubName })}</T>
        </View>
      ))}
      <T variant="caption">{t('privacy.version', { version: PRIVACY_VERSION })}</T>
    </View>
  );
}

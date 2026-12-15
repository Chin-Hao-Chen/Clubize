import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Segmented, T, type IconName } from '@/components/ui';
import type { SignUpRole } from '@/data/DataProvider';
import { LANGS, type Lang } from '@/data/types';
import { LANGUAGE_NAMES, setLanguage } from '@/i18n';
import { useLang } from '@/i18n/useLang';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const ROLES: { role: SignUpRole; icon: IconName }[] = [
  { role: 'staff', icon: 'clipboard-outline' },
  { role: 'parent', icon: 'people-outline' },
  { role: 'player', icon: 'baseball-outline' },
  { role: 'fan', icon: 'megaphone-outline' },
];

/**
 * First screen: pick a language, then who are you? Club staff, parents and players sign up and
 * wait for the club; fans can just look around. The language choice is saved like the one in Me.
 */
export function Welcome({ onChoose, onSignIn }: { onChoose: (role: SignUpRole) => void; onSignIn: () => void }) {
  const { colors } = useTheme();
  const { t, lang } = useLang();
  // This screen has no header, so keep the language picker clear of the clock and notch,
  // and the last link clear of the home indicator.
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xl * 2 }]}>
      <View style={styles.language} accessibilityLabel={t('me.language')}>
        <Ionicons name="globe-outline" size={20} color={colors.muted} accessibilityElementsHidden importantForAccessibility="no" />
        <View style={{ flex: 1 }}>
          <Segmented<Lang>
            options={LANGS.map((l) => ({ key: l, label: LANGUAGE_NAMES[l] }))}
            value={lang}
            onChange={(l) => setLanguage(l)}
          />
        </View>
      </View>
      <View style={[styles.hero, { backgroundColor: colors.navy }]}>
        <Ionicons name="baseball" size={36} color={colors.onNavy} />
        <T variant="title" color={colors.onNavy}>{t('onboarding.title')}</T>
        <T variant="small" color={colors.onNavy}>{t('onboarding.subtitle')}</T>
      </View>
      <T variant="heading">{t('onboarding.whoAreYou')}</T>
      {ROLES.map(({ role, icon }) => (
        <Card key={role} onPress={() => onChoose(role)} accessibilityLabel={t(`roles.${role}`)}>
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: colors.line2 }]}>
              <Ionicons name={icon} size={24} color={colors.accentText} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="bodyStrong">{t(`roles.${role}`)}</T>
              <T variant="small">{t(`onboarding.${role}Hint`)}</T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </View>
        </Card>
      ))}
      <Pressable onPress={onSignIn} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', padding: space.sm }}>
        <T variant="smallStrong" color={colors.accentText}>{t('onboarding.haveAccount')}</T>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.md, width: '100%', maxWidth: 520, alignSelf: 'center' },
  hero: { borderRadius: radius.lg, padding: space.xl, gap: space.sm, marginBottom: space.sm },
  language: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});

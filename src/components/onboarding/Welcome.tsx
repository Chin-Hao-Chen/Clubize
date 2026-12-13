import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card, T, type IconName } from '@/components/ui';
import type { SignUpRole } from '@/data/DataProvider';
import { useLang } from '@/i18n/useLang';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const ROLES: { role: SignUpRole; icon: IconName }[] = [
  { role: 'staff', icon: 'clipboard-outline' },
  { role: 'parent', icon: 'people-outline' },
  { role: 'player', icon: 'baseball-outline' },
  { role: 'fan', icon: 'megaphone-outline' },
];

/** First screen: who are you? Club staff, parents and players sign up and wait for the club; fans can just look around. */
export function Welcome({ onChoose, onSignIn }: { onChoose: (role: SignUpRole) => void; onSignIn: () => void }) {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={styles.wrap}>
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
  wrap: { padding: space.lg, gap: space.md, paddingBottom: space.xl * 2, width: '100%', maxWidth: 520, alignSelf: 'center' },
  hero: { borderRadius: radius.lg, padding: space.xl, gap: space.sm, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});

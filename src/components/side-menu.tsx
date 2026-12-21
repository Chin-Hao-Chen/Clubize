import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClubLogo } from '@/components/club-logo';
import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';

const ITEMS: { key: string; icon: IconName; href: Href }[] = [
  { key: 'menu.venues', icon: 'location-outline', href: '/venues' },
  { key: 'menu.links', icon: 'share-social-outline', href: '/links' },
];

// 首頁左上角的選單按鈕：點開後從左側滑出面板，上方是俱樂部 logo 與名稱，下面是球場資訊、官方帳號
export function SideMenuButton() {
  const theme = useTheme();
  const { t } = useI18n();
  const { current } = useClubs();
  const [open, setOpen] = useState(false);
  // 面板從左側滑入
  const [slide] = useState(() => new Animated.Value(-1));
  useEffect(() => {
    if (open) Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start();
    else slide.setValue(-1);
  }, [open, slide]);
  if (!current) return null;

  function go(href: Href) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('menu.open')}
        hitSlop={10}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
        <Ionicons name="menu" size={28} color={theme.text} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Animated.View
            style={[
              styles.panel,
              { backgroundColor: theme.background, borderColor: theme.border, transform: [{ translateX: slide.interpolate({ inputRange: [-1, 0], outputRange: [-340, 0] }) }] },
            ]}>
            <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
              <View style={styles.head}>
                <ClubLogo name={current.name} url={current.logoUrl} size={44} />
                <ThemedText type="subtitle" numberOfLines={2} style={{ flex: 1 }}>
                  {current.name}
                </ThemedText>
                <Pressable accessibilityRole="button" accessibilityLabel={t('menu.close')} hitSlop={10} onPress={() => setOpen(false)}>
                  <Ionicons name="close" size={26} color={theme.text} />
                </Pressable>
              </View>
              {ITEMS.map((it) => (
                <Pressable
                  key={it.key}
                  accessibilityRole="button"
                  onPress={() => go(it.href)}
                  style={({ pressed }) => [styles.item, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
                  <Icon name={it.icon} size={22} />
                  <ThemedText type="headline" style={{ flex: 1, fontSize: 17 }}>
                    {t(it.key)}
                  </ThemedText>
                  <Icon name="chevron-forward" size={18} />
                </Pressable>
              ))}
            </SafeAreaView>
          </Animated.View>
          <Pressable accessibilityLabel={t('menu.close')} style={styles.backdrop} onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, flexDirection: 'row' },
  panel: { width: '78%', maxWidth: 340, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
});

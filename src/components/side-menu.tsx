import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClubCircle } from '@/components/club-mark';
import { Divider, Row, T, type IconName } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { useClubs } from '@/lib/clubs';
import { space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

const PANEL_WIDTH = 320;

const ITEMS: { key: string; icon: IconName; href: Href }[] = [
  { key: 'menu.teams', icon: 'people-outline', href: '/teams' },
  { key: 'menu.players', icon: 'person-outline', href: '/players' },
  { key: 'menu.venues', icon: 'location-outline', href: '/venues' },
  { key: 'menu.links', icon: 'share-social-outline', href: '/links' },
];

/** 頂欄左邊的選單按鈕：從左側滑出面板，上方是俱樂部，下面是球隊、球員、球場資訊、官方帳號。 */
export function SideMenuButton() {
  const { colors } = useTheme();
  const { t2 } = useLang();
  const { current } = useClubs();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [slide] = useState(() => new Animated.Value(-PANEL_WIDTH));
  useEffect(() => {
    if (open) Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start();
    else slide.setValue(-PANEL_WIDTH);
  }, [open, slide]);
  if (!current) return null;

  const close = () => setOpen(false);
  const go = (href: Href) => {
    close();
    router.push(href);
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t2('menu.open')} hitSlop={8} onPress={() => setOpen(true)} style={styles.button}>
        <Ionicons name="menu" size={28} color={colors.onHeader} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Animated.View
            style={[
              styles.panel,
              { backgroundColor: colors.card, borderRightColor: colors.line, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom, transform: [{ translateX: slide }] },
            ]}>
            <View style={styles.head}>
              <ClubCircle name={current.name} url={current.logoUrl} size={48} rowSize={48} />
              <T variant="heading" numberOfLines={2} style={{ flex: 1 }}>{current.name}</T>
              <Pressable accessibilityRole="button" accessibilityLabel={t2('menu.close')} hitSlop={10} onPress={close}>
                <Ionicons name="close" size={26} color={colors.ink} />
              </Pressable>
            </View>
            {ITEMS.map((it) => (
              <View key={it.key}>
                <Divider />
                <Row title={t2(it.key)} left={<Ionicons name={it.icon} size={22} color={colors.accentText} />} onPress={() => go(it.href)} />
              </View>
            ))}
          </Animated.View>
          <Pressable accessibilityLabel={t2('menu.close')} style={styles.backdrop} onPress={close} />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  overlay: { flex: 1, flexDirection: 'row' },
  panel: { width: '80%', maxWidth: PANEL_WIDTH, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});

import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/v2/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { logoInitial } from '@/lib/club-logo-initial';

// 小 logo（標題旁、清單）：有 logo 時放進白底圓角方框、完整顯示不裁切；沒有 logo 時顯示名稱第一個字的圓形
export function ClubLogo({ name, url, size = 36 }: { name: string; url: string | null | undefined; size?: number }) {
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2, borderColor: theme.border };
  if (url)
    return (
      <View style={[styles.base, box, { borderRadius: size * 0.22, backgroundColor: '#FFFFFF', padding: size * 0.08 }]} accessibilityLabel={name}>
        <Image source={{ uri: url }} style={styles.fill} contentFit="contain" transition={150} />
      </View>
    );
  return (
    <View style={[styles.base, styles.center, box, { backgroundColor: theme.brand }]} accessibilityLabel={name}>
      <ThemedText style={{ color: theme.textOnBrand, fontSize: size * 0.45, lineHeight: size * 0.6, fontWeight: '700' }}>{logoInitial(name)}</ThemedText>
    </View>
  );
}

// 首頁頁首置中的 logo：保留原本比例完整顯示；沒有 logo 時顯示俱樂部名稱
export function ClubBanner({ name, url }: { name: string; url: string | null | undefined }) {
  if (url) return <Image source={{ uri: url }} style={styles.banner} contentFit="contain" transition={150} accessibilityLabel={name} />;
  return (
    <ThemedText type="subtitle" numberOfLines={1} style={{ textAlign: 'center' }}>
      {name}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  banner: { width: 260, height: 72 },
  base: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
});

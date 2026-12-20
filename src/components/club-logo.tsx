import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { logoInitial } from '@/lib/club-logo-initial';

// 圓形俱樂部 logo；沒有 logo 時顯示名稱第一個字
export function ClubLogo({ name, url, size = 36 }: { name: string; url: string | null | undefined; size?: number }) {
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2, borderColor: theme.border };
  if (url) return <Image source={{ uri: url }} style={[styles.base, box]} contentFit="cover" transition={150} accessibilityLabel={name} />;
  return (
    <View style={[styles.base, styles.center, box, { backgroundColor: theme.brand }]} accessibilityLabel={name}>
      <ThemedText style={{ color: theme.textOnBrand, fontSize: size * 0.45, lineHeight: size * 0.6, fontWeight: '700' }}>{logoInitial(name)}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
});

import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { logoInitial } from '@/lib/club-logo-initial';
import { fitInCircle, headerTitleWidth, overflowMargin } from '@/lib/logo-fit';
import { fontSize } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

type Club = { name: string; url: string | null | undefined };

/** 首頁頂欄的高度（不含狀態列），放得下 64 高的 logo（上傳的圖常有透明留邊，實際圖案約 56 高）。 */
export const HOME_HEADER_HEIGHT = 76;

/** 首頁頂欄正中央：只放俱樂部 logo；沒有 logo 時放名稱，太長先縮小字再用「…」。 */
export function ClubHeaderTitle({ name, url }: Club) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.center, { maxWidth: headerTitleWidth(width) }]} accessible accessibilityRole="header" accessibilityLabel={name}>
      {url ? (
        <Image source={{ uri: url }} style={styles.headerLogo} contentFit="contain" transition={150} />
      ) : (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.headerName, { color: colors.onHeader }]}>
          {name}
        </Text>
      )}
    </View>
  );
}

/**
 * 圓形俱樂部 logo：白底、logo 完整放進圓內；沒有 logo 時顯示名稱第一個字。
 * rowSize 是版面上占的高度，圓形可以比它大而不把卡片或清單列撐高。
 */
export function ClubCircle({ name, url, size, rowSize }: Club & { size: number; rowSize: number }) {
  const { colors } = useTheme();
  const [ratio, setRatio] = useState(1);
  const circle = { width: size, height: size, borderRadius: size / 2, marginVertical: overflowMargin(size, rowSize) };
  if (!url)
    return (
      <View style={[styles.center, circle, { backgroundColor: colors.navy }]}>
        <Text style={{ color: colors.onNavy, fontWeight: '700', fontSize: size * 0.4 }}>{logoInitial(name)}</Text>
      </View>
    );
  return (
    <View style={[styles.center, styles.tile, circle, { borderColor: colors.line }]}>
      <Image
        source={{ uri: url }}
        style={fitInCircle(ratio, size)}
        contentFit="contain"
        transition={150}
        onLoad={(e) => setRatio(e.source.width / e.source.height)}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  headerLogo: { width: 200, height: 64 },
  headerName: { maxWidth: '100%', fontWeight: '700', fontSize: fontSize.xl - 2 },
  tile: { backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});

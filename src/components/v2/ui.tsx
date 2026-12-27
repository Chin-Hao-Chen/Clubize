import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/v2/themed-text';
import { BottomTabInset, Colors, Line, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n/v2';
import { friendlyError } from '@/lib/errors';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  return <Ionicons name={name} size={size} color={color ?? theme.textSecondary} />;
}

// 頁面外框：大標題、副標題、可選的頂部主視覺
export function Screen({
  title,
  subtitle,
  hero,
  children,
  tab,
  standalone,
  headerRight,
  headerLeft,
  titleIcon,
  centerTitle,
}: {
  // 置中的頁首內容（首頁的俱樂部 logo）：取代左邊的大標題文字，右邊仍可放 headerRight
  centerTitle?: ReactNode;
  // 標題左邊的小圖（例如俱樂部 logo）
  titleIcon?: ReactNode;
  // 沒有導覽列的頁面（登入等）：避開狀態列與瀏海，內容再往下一點
  standalone?: boolean;
  headerRight?: ReactNode;
  // 置中頁首的左側（首頁的選單按鈕）
  headerLeft?: ReactNode;
  title?: string;
  subtitle?: string;
  hero?: ReactNode;
  children: ReactNode;
  tab?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.fill} edges={tab || standalone ? ['top'] : []}>
        {centerTitle ? (
          <View style={[styles.pageHeader, { paddingTop: tab && Platform.OS === 'web' ? 72 : Spacing.two }]}>
            <View style={{ flex: 1, alignItems: 'flex-start' }}>{headerLeft}</View>
            <View style={{ flexShrink: 1, alignItems: 'center' }}>{centerTitle}</View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>{headerRight}</View>
          </View>
        ) : title ? (
          // 草野球式頁首：粗體大標題固定在最上方，頭像在右上角與標題同一行（放在捲動區外，手機上不會跑位）
          <View style={[styles.pageHeader, { paddingTop: tab && Platform.OS === 'web' ? 72 : Spacing.two }]}>
            {titleIcon}
            <ThemedText type="title" style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </ThemedText>
            {headerRight}
          </View>
        ) : null}
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: title || centerTitle ? 0 : standalone ? Spacing.five : tab ? (Platform.OS === 'web' ? 80 : Spacing.two) : Spacing.two }]}>
          {title && subtitle ? (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          ) : null}
          {hero}
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: 'brand' | 'accent' }) {
  const theme = useTheme();
  // 主視覺卡片固定用深色（深色模式也一樣），上面的白字才看得清楚
  const bg = tone === 'brand' ? Colors.light.brand : tone === 'accent' ? theme.accent : theme.backgroundElement;
  return <View style={[styles.card, { backgroundColor: bg, borderColor: tone ? (tone === 'brand' ? theme.border : bg) : theme.border }, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: Spacing.two, marginTop: Spacing.three }}>
      <View style={styles.sectionHeader}>
        <ThemedText type="label" themeColor="textSecondary">
          {title}
        </ThemedText>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy,
  variant = 'primary',
  disabled,
  icon,
  compact,
  accessibilityLabel,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  busy?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  icon?: IconName;
  compact?: boolean;
}) {
  const theme = useTheme();
  // 草野球式按鈕：主要＝黑底，次要／危險＝框線，ghost＝純文字
  const bg = { primary: theme.brand, secondary: theme.backgroundElement, danger: 'transparent', ghost: 'transparent' }[variant];
  const fg = { primary: theme.textOnBrand, secondary: theme.text, danger: theme.accent, ghost: theme.text }[variant];
  const bd = { primary: theme.brand, secondary: theme.border, danger: theme.border, ghost: 'transparent' }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: bg, borderColor: bd, opacity: disabled ? 0.35 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          {label ? (
            <ThemedText type="smallBold" style={{ color: fg }}>
              {label}
            </ThemedText>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }, style]}
        {...props}
      />
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: theme.accentSoft }]}>
      <Icon name="alert-circle" color={theme.accent} />
      <ThemedText type="small" style={{ color: theme.accent, flex: 1 }}>
        {translateError(message, t)}
      </ThemedText>
    </View>
  );
}

export function translateError(message: string, t: (k: string) => string): string {
  const key = message.startsWith('errors.') ? message : friendlyError({ message });
  return key.startsWith('errors.') ? t(key) : key;
}

export function EmptyState({ icon, text }: { icon: IconName; text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <Icon name={icon} size={28} />
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
        {text}
      </ThemedText>
    </View>
  );
}

export function IconTile({ name, tone = 'brand' }: { name: IconName; tone?: 'brand' | 'accent' | 'success' }) {
  const theme = useTheme();
  const bg = { brand: theme.brandSoft, accent: theme.accentSoft, success: theme.successSoft }[tone];
  const fg = { brand: theme.brand, accent: theme.accent, success: theme.success }[tone];
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      <Ionicons name={name} size={20} color={fg} />
    </View>
  );
}

// 分段選擇器（簽到、狀態、球隊選擇等）
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  wrap,
  scroll,
  equal,
}: {
  options: { value: T; label: string; color?: string }[];
  // 每個按鈕一樣大（例如守備位置）
  equal?: boolean;
  value: T | null;
  onChange: (v: T) => void;
  wrap?: boolean;
  // 標籤排成一列，左右滑動（延伸到畫面邊緣）
  scroll?: boolean;
}) {
  const theme = useTheme();
  const chip = wrap || scroll;
  const chips = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(o.value)}
        style={[
          chip ? styles.chip : styles.segment,
          equal && styles.equalChip,
          chip && { backgroundColor: on ? theme.brand : theme.backgroundElement, borderColor: on ? theme.brand : theme.border },
          !chip && on && { backgroundColor: o.color ?? theme.brand },
        ]}>
        <ThemedText
          type="small"
          numberOfLines={1}
          style={{ fontWeight: on ? 800 : 600, color: on ? theme.textOnBrand : chip ? theme.text : theme.textSecondary }}>
          {o.label}
        </ThemedText>
      </Pressable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipScrollContent}>
        {chips}
      </ScrollView>
    );
  }
  return (
    <View style={[wrap ? styles.chips : styles.segmented, !wrap && { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>{chips}</View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.three + 4,
    gap: Spacing.two + 4,
    paddingBottom: BottomTabInset + Spacing.five,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: Spacing.two, paddingHorizontal: Spacing.three + 4, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  card: { padding: Spacing.three, borderRadius: Radius.lg, gap: Spacing.two + 2, borderWidth: Line },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  button: { flexDirection: 'row', gap: 8, minHeight: 50, paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: Radius.md, borderWidth: Line, alignItems: 'center', justifyContent: 'center' },
  buttonCompact: { minHeight: 38, paddingVertical: 6, paddingHorizontal: 14, borderRadius: Radius.sm },
  field: { gap: 6 },
  input: { borderRadius: Radius.sm, borderWidth: Line, paddingHorizontal: 12, minHeight: 48, paddingVertical: 10, fontSize: 16 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: Radius.md },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 22, paddingHorizontal: 14, borderRadius: Radius.md, borderWidth: Line, borderStyle: 'dashed' },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', padding: 3, borderRadius: Radius.md, gap: 3, borderWidth: Line },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipScroll: { marginHorizontal: -(Spacing.three + 4), flexGrow: 0 },
  chipScrollContent: { flexDirection: 'row', gap: 6, paddingHorizontal: Spacing.three + 4 },
  equalChip: { width: '23%', flexGrow: 0, alignItems: 'center', paddingHorizontal: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: Radius.sm, borderWidth: Line },
});

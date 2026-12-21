import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useLang } from '@/i18n/useLang';
import { fontSize, radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.screen}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} /> : undefined}>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const base = [styles.card, { backgroundColor: colors.card, borderColor: colors.line }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

export function T({
  children,
  variant = 'body',
  color,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: 'title' | 'heading' | 'body' | 'bodyStrong' | 'small' | 'smallStrong' | 'caption';
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { colors } = useTheme();
  const v = textVariants[variant];
  const muted = variant === 'small' || variant === 'caption';
  return (
    <Text numberOfLines={numberOfLines} style={[v, { color: color ?? (muted ? colors.muted : colors.ink) }, style]}>
      {children}
    </Text>
  );
}

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <T variant="heading">{title}</T>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="link" hitSlop={12}>
          <Text style={[textVariants.smallStrong, { color: colors.accentText }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export type ChipTone = 'orange' | 'ok' | 'warn' | 'blue' | 'purple' | 'neutral';

export function Chip({ label, tone = 'neutral' }: { label: string; tone?: ChipTone }) {
  const { colors } = useTheme();
  const map: Record<ChipTone, [string, string]> = {
    orange: [colors.orangeBg, colors.orangeFg],
    ok: [colors.okBg, colors.okFg],
    warn: [colors.warnBg, colors.warnFg],
    blue: [colors.blueBg, colors.blueFg],
    purple: [colors.purpleBg, colors.purpleFg],
    neutral: [colors.line2, colors.muted],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[textVariants.caption, { color: fg, fontWeight: '700' }]}>{label}</Text>
    </View>
  );
}

/** Pill-style segmented control (My teams / All teams, Light / Dark / System…). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.line2 }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: colors.card }]}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[textVariants.small, { color: on ? colors.ink : colors.muted, fontWeight: on ? '700' : '500' }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  selected,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const filled = variant === 'primary' || selected;
  const bg = filled ? colors.navy : colors.card;
  const fg = filled ? colors.onNavy : variant === 'danger' ? colors.danger : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: filled ? colors.navy : colors.line },
        (pressed || disabled) && styles.pressed,
      ]}>
      {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[textVariants.bodyStrong, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron = !!onPress,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  const { colors } = useTheme();
  const content = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="bodyStrong" numberOfLines={2}>{title}</T>
        {subtitle ? <T variant="small" numberOfLines={2}>{subtitle}</T> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }} />;
}

/** Square badge with team abbreviation or jersey number. */
export function Badge({ text, size = 40, round = false }: { text: string; size?: number; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { width: size, height: size, backgroundColor: colors.navy }, round && { borderRadius: size / 2 }]}>
      <Text style={{ color: colors.onNavy, fontWeight: '700', fontSize: size > 44 ? 18 : 14 }}>{text}</Text>
    </View>
  );
}

/** Round profile photo, or a round badge (number, initials) when there is no photo to show. */
export function Avatar({ url, text, size = 40 }: { url: string | null | undefined; text: string; size?: number }) {
  if (!url) return <Badge text={text} size={size} round />;
  return <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" accessibilityIgnoresInvertColors />;
}

export function Loading() {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]} accessibilityLabel={t('common.loading')}>
      <ActivityIndicator color={colors.muted} />
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg, gap: space.md, padding: space.xl }]}>
      <T variant="bodyStrong">{t('common.error')}</T>
      <T variant="small" style={{ textAlign: 'center' }}>{error instanceof Error ? error.message : String(error)}</T>
      {onRetry ? <Button label={t('common.retry')} onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <T variant="small" style={{ textAlign: 'center', paddingVertical: space.xl }}>{text}</T>;
}

const textVariants = StyleSheet.create({
  title: { fontSize: fontSize.xl, fontWeight: '700' },
  heading: { fontSize: fontSize.lg, fontWeight: '700' },
  body: { fontSize: fontSize.md, lineHeight: 22 },
  bodyStrong: { fontSize: fontSize.md, fontWeight: '600' },
  small: { fontSize: fontSize.sm, lineHeight: 20 },
  smallStrong: { fontSize: fontSize.sm, fontWeight: '700' },
  caption: { fontSize: fontSize.xs },
});

const styles = StyleSheet.create({
  // On wide browser windows the content stays a readable column.
  screen: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2, width: '100%', maxWidth: 760, alignSelf: 'center' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  pressed: { opacity: 0.6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { alignSelf: 'flex-start', paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill },
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  segment: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: space.sm },
  button: {
    minHeight: 44, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.sm },
  badge: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

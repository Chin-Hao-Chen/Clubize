import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { fontSize, radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { T } from './ui';

/** Form controls that work the same on phones and in the browser (no native pickers). */

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T variant="smallStrong">{label}</T>
      {children}
      {error ? <T variant="caption" color={colors.danger}>{error}</T> : hint ? <T variant="caption">{hint}</T> : null}
    </View>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  multiline,
  keyboardType,
  autoCapitalize,
  maxLength,
  readOnly,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  /** 只能看、不能改：灰底灰字。 */
  readOnly?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Field label={label} hint={hint} error={error}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
        readOnly={readOnly}
        accessibilityLabel={label}
        style={[
          styles.input,
          multiline && styles.multiline,
          { borderColor: error ? colors.danger : colors.line, color: readOnly ? colors.muted : colors.ink, backgroundColor: readOnly ? colors.bg : colors.card },
        ]}
      />
    </Field>
  );
}

/** A row of selectable pills: one value out of a few. */
export function ChoiceChips<K extends string>({
  label,
  options,
  value,
  onChange,
  hint,
  equal,
}: {
  label?: string;
  options: { key: K; label: string }[];
  value: K | null;
  onChange: (k: K) => void;
  hint?: string;
  /** 每個按鈕一樣大（例如守備位置）。 */
  equal?: boolean;
}) {
  const { colors } = useTheme();
  const chips = (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.chip,
              equal && styles.equalChip,
              { borderColor: on ? colors.navy : colors.line, backgroundColor: on ? colors.navy : colors.card },
              pressed && { opacity: 0.6 },
            ]}>
            {on && !equal ? <Ionicons name="checkmark" size={14} color={colors.onNavy} /> : null}
            <Text numberOfLines={1} style={{ color: on ? colors.onNavy : colors.ink, fontSize: fontSize.sm, fontWeight: on ? '700' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!label) return chips;
  return <Field label={label} hint={hint}>{chips}</Field>;
}

/** 可多選的標籤列（例如活動的球隊）。 */
export function MultiChips<K extends string>({
  label,
  options,
  value,
  onChange,
  hint,
}: {
  label?: string;
  options: { key: K; label: string }[];
  value: K[];
  onChange: (v: K[]) => void;
  hint?: string;
}) {
  const { colors } = useTheme();
  const chips = (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = value.includes(o.key);
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(on ? value.filter((k) => k !== o.key) : [...value, o.key])}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: on ? colors.navy : colors.line, backgroundColor: on ? colors.navy : colors.card },
              pressed && { opacity: 0.6 },
            ]}>
            {on ? <Ionicons name="checkmark" size={14} color={colors.onNavy} /> : null}
            <Text style={{ color: on ? colors.onNavy : colors.ink, fontSize: fontSize.sm, fontWeight: on ? '700' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!label) return chips;
  return <Field label={label} hint={hint}>{chips}</Field>;
}

export function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        {hint ? <T variant="caption">{hint}</T> : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: colors.switchOn }} />
    </View>
  );
}

/** A checkbox with a label, e.g. for accepting the privacy notice. */
export function Checkbox({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      style={styles.checkRow}>
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={24} color={value ? colors.navy : colors.muted} />
      <View style={{ flex: 1 }}>{typeof label === 'string' ? <T variant="small">{label}</T> : label}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 16 },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36,
    paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1,
  },
  equalChip: { width: '23%', flexGrow: 0, justifyContent: 'center', paddingHorizontal: space.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.xs },
});

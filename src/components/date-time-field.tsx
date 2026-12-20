import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey } from '@/lib/calendar';

// 日期或時間欄位：iPhone 用系統的精簡選擇器；網頁版沒有原生選擇器，改用文字欄位（2027-04-12／18:30）
export function DateTimeField({
  label,
  value,
  onChange,
  mode,
}: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  mode: 'date' | 'time';
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
        {label}
      </ThemedText>
      {Platform.OS === 'web' ? (
        <WebInput value={value} onChange={onChange} mode={mode} />
      ) : (
        <DateTimePicker value={value} mode={mode} display="compact" accentColor={theme.brand} onValueChange={(_, d) => onChange(d)} />
      )}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const show = (d: Date, mode: 'date' | 'time') => (mode === 'date' ? dayKey(d) : `${pad(d.getHours())}:${pad(d.getMinutes())}`);

// 把輸入的日期或時間套到原本的值上（另一半保持不變）；格式不對時回傳 null
export function applyText(base: Date, text: string, mode: 'date' | 'time'): Date | null {
  const d = new Date(base);
  if (mode === 'date') {
    const m = text.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    d.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getMonth() === Number(m[2]) - 1 ? d : null;
  }
  const m = text.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

function WebInput({ value, onChange, mode }: { value: Date; onChange: (d: Date) => void; mode: 'date' | 'time' }) {
  const theme = useTheme();
  const shown = show(value, mode);
  const [text, setText] = useState(shown);
  // 值從外面改變時（例如另一個欄位改了日期）跟著更新顯示
  const [last, setLast] = useState(shown);
  if (shown !== last) {
    setLast(shown);
    setText(shown);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(s) => {
        setText(s);
        const d = applyText(value, s, mode);
        if (d) onChange(d);
      }}
      placeholder={mode === 'date' ? '2027-04-12' : '18:30'}
      placeholderTextColor={theme.textSecondary}
      style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  input: { borderWidth: Line, borderRadius: Radius.sm, paddingHorizontal: 10, minHeight: 40, minWidth: 120, fontSize: 16 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, monthGrid } from '@/lib/calendar';

// 月曆：週一開始，有活動的日子下面標一個點，今天加框，選到的日子塗黑
export function MonthCalendar({
  month,
  onMonth,
  selected,
  onSelect,
  marked,
  locale,
}: {
  month: Date; // 該月任一天
  onMonth: (d: Date) => void;
  selected: string | null; // dayKey
  onSelect: (key: string | null) => void;
  marked: Set<string>;
  locale: string;
}) {
  const theme = useTheme();
  const y = month.getFullYear();
  const m = month.getMonth();
  const today = dayKey(new Date());
  // 2024-01-01 是星期一，用來產生在地化的星期名稱
  const weekdays = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' }));
  const title = month.toLocaleDateString(locale, { year: 'numeric', month: 'long' });

  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="‹" hitSlop={10} onPress={() => onMonth(new Date(y, m - 1, 1))}>
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </Pressable>
        <ThemedText type="smallBold">{title}</ThemedText>
        <Pressable accessibilityRole="button" accessibilityLabel="›" hitSlop={10} onPress={() => onMonth(new Date(y, m + 1, 1))}>
          <Ionicons name="chevron-forward" size={22} color={theme.text} />
        </Pressable>
      </View>
      <View style={styles.row}>
        {weekdays.map((w, i) => (
          <ThemedText key={i} type="small" themeColor="textSecondary" style={styles.weekday}>
            {w}
          </ThemedText>
        ))}
      </View>
      {monthGrid(y, m).map((week, i) => (
        <View key={i} style={styles.row}>
          {week.map((d, j) => {
            if (!d) return <View key={j} style={styles.cell} />;
            const key = dayKey(d);
            const on = key === selected;
            return (
              <Pressable
                key={j}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => onSelect(on ? null : key)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    on && { backgroundColor: theme.brand },
                    !on && key === today && { borderWidth: 1.5, borderColor: theme.brand },
                  ]}>
                  <ThemedText type="small" style={{ fontWeight: on || key === today ? 800 : 500, color: on ? theme.textOnBrand : theme.text }}>
                    {d.getDate()}
                  </ThemedText>
                </View>
                <View style={[styles.dot, { backgroundColor: marked.has(key) ? theme.lamp : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: Radius.lg, borderWidth: Line, padding: 10, gap: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingBottom: 6 },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  day: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 1 },
});

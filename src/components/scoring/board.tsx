import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextProps } from 'react-native';

import { useI18n } from '@/i18n/v2';
import type { LiveSnapshot } from '@/lib/scoring/engine';

// 比賽頁用的計分板配色（B 計分板風）：黑底、黃色比分、會亮的燈號
export const SB = {
  bg: '#0A0A0A',
  panel: '#111111',
  line: '#2A2A2A',
  text: '#F0F0F0',
  dim: '#9A9A9A',
  off: '#2A2A2A',
  lamp: '#F2B134',
  ball: '#3FBF6F',
  out: '#E5533F',
} as const;

// 計分板上的文字（固定淺色，不跟著淺色／深色模式變）
export function SBText({ style, dim, ...rest }: TextProps & { dim?: boolean }) {
  return <Text {...rest} style={[{ color: dim ? SB.dim : SB.text, fontSize: 14, lineHeight: 19 }, style]} />;
}

// 大比分：客隊、局數、主隊；下方是好壞球與出局燈號
export function Scoreboard({ names, score, snap, status }: { names: [string, string]; score: [number, number]; snap: LiveSnapshot; status: string | null }) {
  const { t } = useI18n();
  const live = !snap.over && status === null;
  const team = (side: 0 | 1) => (
    <View style={styles.team}>
      {/* 隊名最多兩行，固定高度讓兩邊的比分對齊 */}
      <View style={{ height: 38, justifyContent: 'flex-end' }}>
        <SBText dim numberOfLines={2} style={{ textAlign: 'center' }}>
          {t(side === 0 ? 'score.away' : 'score.home')} {names[side]}
        </SBText>
      </View>
      <Text style={styles.big}>{score[side]}</Text>
    </View>
  );
  return (
    <View style={styles.board}>
      <View style={styles.boardRow}>
        {team(0)}
        <View style={styles.inning}>
          {live ? (
            <>
              <SBText style={{ fontSize: 22, lineHeight: 26, fontWeight: '800' }}>
                {snap.inning} {snap.top ? '▲' : '▼'}
              </SBText>
              <SBText dim style={{ fontSize: 12 }}>
                {t(snap.top ? 'score.topShort' : 'score.bottomShort')}
              </SBText>
            </>
          ) : (
            <SBText style={{ fontSize: 15, fontWeight: '800' }}>{status ?? t('gameStatus.final')}</SBText>
          )}
        </View>
        {team(1)}
      </View>
      {live ? <CountDots balls={snap.balls} strikes={snap.strikes} outs={snap.outs} /> : null}
    </View>
  );
}

// 比分表：左邊隊名固定、中間逐局可橫向捲動、右邊 R/H/E 固定
export function LineScore({ names, snap, score, innings, final }: { names: [string, string]; snap: LiveSnapshot; score: [number, number]; innings: number; final?: boolean }) {
  const { t } = useI18n();
  const n = Math.max(innings, snap.inning);
  const done = final || snap.over;
  const cols = Array.from({ length: n }, (_, i) => i);
  const current = (side: number, i: number) => !done && i + 1 === snap.inning && (side === 0) === snap.top;
  const cell = (side: 0 | 1, i: number) => {
    const v = snap.runs[side]?.[i];
    if (v === undefined) return done && side === 1 && score[1] > score[0] && i + 1 >= snap.inning ? 'X' : '';
    return String(v);
  };
  return (
    <View style={styles.box}>
      <View style={styles.names}>
        <SBText style={styles.th}> </SBText>
        {names.map((nm, i) => (
          <SBText key={i} numberOfLines={1} style={styles.name}>
            {nm}
          </SBText>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, overflow: 'hidden' }}>
        <View>
          <View style={styles.row}>
            {cols.map((i) => (
              <SBText key={i} dim={done || i + 1 !== snap.inning} style={[styles.th, styles.c]}>
                {i + 1}
              </SBText>
            ))}
          </View>
          {([0, 1] as const).map((side) => (
            <View key={side} style={styles.row}>
              {cols.map((i) => (
                <SBText key={i} style={[styles.td, styles.c, current(side, i) && { backgroundColor: '#3A2C0C', color: SB.lamp }]}>
                  {cell(side, i)}
                </SBText>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={styles.totals}>
        <View style={styles.row}>
          {(['r', 'h', 'e'] as const).map((k) => (
            <SBText key={k} style={[styles.th, styles.c, k === 'r' ? { color: SB.lamp } : { color: SB.dim }]}>
              {t(`score.line.${k}`)}
            </SBText>
          ))}
        </View>
        {([0, 1] as const).map((side) => (
          <View key={side} style={styles.row}>
            <SBText style={[styles.td, styles.c, { fontWeight: '900', color: SB.lamp }]}>{score[side]}</SBText>
            <SBText style={[styles.td, styles.c]}>{snap.hits[side]}</SBText>
            <SBText style={[styles.td, styles.c]}>{snap.errors[side]}</SBText>
          </View>
        ))}
      </View>
    </View>
  );
}

// 好壞球與出局的燈號
export function CountDots({ balls, strikes, outs }: { balls: number; strikes: number; outs: number }) {
  const { t } = useI18n();
  const group = (label: string, n: number, max: number, color: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <SBText dim style={{ fontSize: 13 }}>
        {label}
      </SBText>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: max }, (_, i) => (
          <View key={i} style={[styles.dot, i < n ? { backgroundColor: color, shadowColor: color, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } } : { backgroundColor: SB.off }]} />
        ))}
      </View>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={`${t('score.b')} ${balls} · ${t('score.s')} ${strikes} · ${t('score.o')} ${outs}`}>
      {group(t('score.b'), balls, 3, SB.ball)}
      {group(t('score.s'), strikes, 2, SB.lamp)}
      {group(t('score.o'), outs, 2, SB.out)}
    </View>
  );
}

// 壘包圖：有跑者的壘包亮黃色，裡面寫打序
export function Diamond({ bases, labels, size = 96 }: { bases: boolean[]; labels?: (string | null)[]; size?: number }) {
  const b = size * 0.22;
  const pos = [
    { left: size - b * 1.25, top: size / 2 - b / 2 },
    { left: size / 2 - b / 2, top: b * 0.25 },
    { left: b * 0.25, top: size / 2 - b / 2 },
  ];
  const names = ['1B', '2B', '3B'].filter((_, i) => bases[i]).join(', ');
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={names || '—'}>
      <View style={{ position: 'absolute', left: size * 0.2, top: size * 0.2, width: size * 0.6, height: size * 0.6, borderWidth: 2, borderColor: SB.line, transform: [{ rotate: '45deg' }] }} />
      {pos.map((p, i) => (
        <View key={i} style={[styles.base, { left: p.left, top: p.top, width: b, height: b, backgroundColor: bases[i] ? SB.lamp : SB.bg, borderColor: bases[i] ? SB.lamp : '#555555' }]}>
          {bases[i] && labels?.[i] ? <Text style={{ transform: [{ rotate: '-45deg' }], fontSize: 11, lineHeight: 13, fontWeight: '900', color: '#0A0A0A' }}>{labels[i]}</Text> : null}
        </View>
      ))}
      <View style={[styles.base, { left: size / 2 - b / 2, top: size - b * 1.15, width: b, height: b, backgroundColor: '#555555', borderColor: '#555555' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderWidth: 2, borderColor: SB.line, borderRadius: 14, padding: 16, gap: 14, backgroundColor: SB.panel },
  boardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  team: { flex: 1, alignItems: 'center', gap: 4 },
  big: { fontSize: 60, lineHeight: 64, fontWeight: '900', color: SB.lamp, fontVariant: ['tabular-nums'] },
  inning: { alignItems: 'center', gap: 2, width: 72 },
  box: { flexDirection: 'row', borderTopWidth: 1, borderColor: SB.line, paddingTop: 6 },
  names: { width: 84 },
  totals: { backgroundColor: SB.bg },
  row: { flexDirection: 'row' },
  th: { fontSize: 12, lineHeight: 16, fontWeight: '800', paddingVertical: 6, textAlign: 'center' },
  name: { fontSize: 14, lineHeight: 18, fontWeight: '800', paddingVertical: 7, paddingHorizontal: 4 },
  td: { fontSize: 16, lineHeight: 18, fontWeight: '700', paddingVertical: 7, fontVariant: ['tabular-nums'] },
  c: { width: 26, textAlign: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8 },
  base: { position: 'absolute', borderWidth: 2, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center' },
});

// 計分板上的按鈕：主要＝黃底黑字，次要＝深色框線
export function SBButton({ label, onPress, variant = 'secondary', disabled, busy, height = 48 }: { label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'ghost'; disabled?: boolean; busy?: boolean; height?: number }) {
  const bg = { primary: SB.lamp, secondary: 'transparent', ghost: 'transparent' }[variant];
  const fg = { primary: '#0A0A0A', secondary: SB.text, ghost: SB.dim }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, height, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: '#333333' },
        { opacity: disabled ? 0.35 : pressed ? 0.75 : 1 },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: 15, fontWeight: variant === 'primary' ? '800' : '600' }}>{label}</Text>}
    </Pressable>
  );
}

import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextProps } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useI18n } from '@/i18n/v2';
import type { LiveSnapshot } from '@/lib/scoring/engine';

// 比賽頁的計分板配色：深色是黑底黃字的電子計分板，淺色是白底深色字、黃色只標重點；跟著 App 的外觀設定（沒設定時跟系統）
const DARK = {
  bg: '#0A0A0A', panel: '#111111', line: '#2A2A2A', text: '#F0F0F0', dim: '#9A9A9A', off: '#2A2A2A',
  lamp: '#F2B134', onLamp: '#0A0A0A', score: '#F2B134', ball: '#3FBF6F', out: '#E5533F', glow: true,
  curBg: '#3A2C0C', curFg: '#F2B134', baseEmpty: '#555555', plate: '#555555', btnLine: '#333333',
  ballBg: '#17361F', strikeBg: '#3A2C0C', strikeFg: '#F2B134', foulBg: '#222222',
  outBg: '#4A1C17', outFg: '#FF8A7A', runBg: '#13263A', runFg: '#7DB8F0', team: '#F2B134',
};
const LIGHT: typeof DARK = {
  bg: '#F2F2F2', panel: '#FFFFFF', line: '#D9D9D9', text: '#111111', dim: '#666666', off: '#E2E2E2',
  lamp: '#F2B134', onLamp: '#111111', score: '#111111', ball: '#2F6B4F', out: '#C0392B', glow: false,
  curBg: '#FCEFD3', curFg: '#8A5A00', baseEmpty: '#BBBBBB', plate: '#999999', btnLine: '#D9D9D9',
  ballBg: '#E2EFE8', strikeBg: '#FCEFD3', strikeFg: '#8A5A00', foulBg: '#EAEAEA',
  outBg: '#F8E3E0', outFg: '#C0392B', runBg: '#E3EEF8', runFg: '#1F5F99', team: '#8A5A00',
};
export type SBPalette = typeof DARK;
export function useSB(): SBPalette {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}

// 計分板上的文字（顏色跟著計分板配色）
export function SBText({ style, dim, ...rest }: TextProps & { dim?: boolean }) {
  const p = useSB();
  return <Text {...rest} style={[{ color: dim ? p.dim : p.text, fontSize: 14, lineHeight: 19 }, style]} />;
}

// 大比分：客隊、局數、主隊；下方是好壞球與出局燈號
export function Scoreboard({ names, score, snap, status }: { names: [string, string]; score: [number, number]; snap: LiveSnapshot; status: string | null }) {
  const { t } = useI18n();
  const p = useSB();
  const live = !snap.over && status === null;
  const team = (side: 0 | 1) => (
    <View style={styles.team}>
      {/* 隊名最多兩行，固定高度讓兩邊的比分對齊 */}
      <View style={{ height: 38, justifyContent: 'flex-end' }}>
        <SBText dim numberOfLines={2} style={{ textAlign: 'center' }}>
          {t(side === 0 ? 'score.away' : 'score.home')} {names[side]}
        </SBText>
      </View>
      <Text style={[styles.big, { color: p.score }]}>{score[side]}</Text>
    </View>
  );
  return (
    <View style={[styles.board, { borderColor: p.line, backgroundColor: p.panel }]}>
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

// 記分畫面上方的精簡比分：客 3 : 4 主。大小字各自一個 Text：iOS 整段文字用第一個字的行高，巢狀放會切掉比分上半部
export function ScoreLine({ score }: { score: [number, number] }) {
  const { t } = useI18n();
  const [away, home] = [t('score.away'), t('score.home')];
  return (
    <View accessible accessibilityLabel={`${away} ${score[0]} : ${score[1]} ${home}`} style={styles.scoreLine}>
      <SBText dim>{away}</SBText>
      <SBText style={styles.scoreText}>{score[0]}</SBText>
      <SBText dim style={styles.scoreText}>
        :
      </SBText>
      <SBText style={styles.scoreText}>{score[1]}</SBText>
      <SBText dim>{home}</SBText>
    </View>
  );
}

// 比分表：左邊隊名固定、中間逐局可橫向捲動、右邊 R/H/E 固定
export function LineScore({ names, snap, score, innings, final }: { names: [string, string]; snap: LiveSnapshot; score: [number, number]; innings: number; final?: boolean }) {
  const { t } = useI18n();
  const p = useSB();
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
    <View style={[styles.box, { borderColor: p.line }]}>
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
                <SBText key={i} style={[styles.td, styles.c, current(side, i) && { backgroundColor: p.curBg, color: p.curFg }]}>
                  {cell(side, i)}
                </SBText>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ backgroundColor: p.bg }}>
        <View style={styles.row}>
          {(['r', 'h', 'e'] as const).map((k) => (
            <SBText key={k} style={[styles.th, styles.c, k === 'r' ? { color: p.team } : { color: p.dim }]}>
              {t(`score.line.${k}`)}
            </SBText>
          ))}
        </View>
        {([0, 1] as const).map((side) => (
          <View key={side} style={styles.row}>
            <SBText style={[styles.td, styles.c, { fontWeight: '900', color: p.team }]}>{score[side]}</SBText>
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
  const p = useSB();
  const group = (label: string, n: number, max: number, color: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <SBText dim style={{ fontSize: 13 }}>
        {label}
      </SBText>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: max }, (_, i) => (
          <View key={i} style={[styles.dot, i < n ? { backgroundColor: color, shadowColor: color, shadowOpacity: p.glow ? 0.9 : 0, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } } : { backgroundColor: p.off }]} />
        ))}
      </View>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={`${t('score.b')} ${balls} · ${t('score.s')} ${strikes} · ${t('score.o')} ${outs}`}>
      {group(t('score.b'), balls, 3, p.ball)}
      {group(t('score.s'), strikes, 2, p.lamp)}
      {group(t('score.o'), outs, 2, p.out)}
    </View>
  );
}

// 壘包圖：有跑者的壘包亮黃色，裡面寫打序
export function Diamond({ bases, labels, size = 96 }: { bases: boolean[]; labels?: (string | null)[]; size?: number }) {
  const p = useSB();
  const b = size * 0.22;
  const pos = [
    { left: size - b * 1.25, top: size / 2 - b / 2 },
    { left: size / 2 - b / 2, top: b * 0.25 },
    { left: b * 0.25, top: size / 2 - b / 2 },
  ];
  const names = ['1B', '2B', '3B'].filter((_, i) => bases[i]).join(', ');
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={names || '—'}>
      <View style={{ position: 'absolute', left: size * 0.2, top: size * 0.2, width: size * 0.6, height: size * 0.6, borderWidth: 2, borderColor: p.line, transform: [{ rotate: '45deg' }] }} />
      {pos.map((q, i) => (
        <View key={i} style={[styles.base, { left: q.left, top: q.top, width: b, height: b, backgroundColor: bases[i] ? p.lamp : p.panel, borderColor: bases[i] ? p.lamp : p.baseEmpty }]}>
          {bases[i] && labels?.[i] ? <Text style={{ transform: [{ rotate: '-45deg' }], fontSize: 11, lineHeight: 13, fontWeight: '900', color: '#0A0A0A' }}>{labels[i]}</Text> : null}
        </View>
      ))}
      <View style={[styles.base, { left: size / 2 - b / 2, top: size - b * 1.15, width: b, height: b, backgroundColor: p.plate, borderColor: p.plate }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  board: { borderWidth: 2, borderRadius: 14, padding: 16, gap: 14 },
  boardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  team: { flex: 1, alignItems: 'center', gap: 4 },
  big: { fontSize: 60, lineHeight: 64, fontWeight: '900', fontVariant: ['tabular-nums'] },
  scoreLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scoreText: { fontSize: 26, lineHeight: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
  inning: { alignItems: 'center', gap: 2, width: 72 },
  box: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 6 },
  names: { width: 84 },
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
  const p = useSB();
  const bg = { primary: p.lamp, secondary: 'transparent', ghost: 'transparent' }[variant];
  const fg = { primary: '#0A0A0A', secondary: p.text, ghost: p.dim }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, height, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: p.btnLine },
        { opacity: disabled ? 0.35 : pressed ? 0.75 : 1 },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: 15, fontWeight: variant === 'primary' ? '800' : '600' }}>{label}</Text>}
    </Pressable>
  );
}

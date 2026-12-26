import { StyleSheet, View } from 'react-native';

import { SBText, useSB } from '@/components/scoring/board';
import { useI18n } from '@/i18n/v2';
import { boxScore } from '@/lib/scoring/box';
import { playerLabel, type GameContext } from '@/lib/scoring/data';
import type { GameState } from '@/lib/scoring/engine';
import { fieldErrors, isSlot } from '@/lib/scoring/slots';
import { ip } from '@/lib/scoring/stats';

// 攻守紀錄表：兩隊各一張，打者依棒次（代打、代跑排在原棒次下面），投手依上場順序
export function BoxScore({ ctx, state }: { ctx: GameContext; state: GameState }) {
  const { t } = useI18n();
  const p = useSB();
  const names: [string, string] = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];
  const label = (id: string) => playerLabel(ctx.players, id);
  const head = (title: string, cols: string[]) => (
    <View style={[styles.row, styles.head, { borderBottomColor: p.line }]}>
      <SBText dim style={[styles.name, styles.h]}>
        {title}
      </SBText>
      {cols.map((c, i) => (
        <SBText key={c} dim style={[styles.cell, styles.h, i === 0 && cols.length === 6 && styles.pos]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {c}
        </SBText>
      ))}
    </View>
  );
  const cells = (vals: (string | number)[]) => vals.map((v, i) => <SBText key={i} numberOfLines={1} style={[styles.cell, i === 0 && vals.length === 6 && styles.pos]}>{v}</SBText>);

  return (
    <View style={{ gap: 18 }}>
      {([0, 1] as const).map((side) => {
        const { batters, pitchers } = boxScore(state, side);
        // 沒有名單的對手：失誤只記守位
        const byPos = fieldErrors(state, side);
        const unknown = state.errors[side] - batters.reduce((n, b) => n + b.e, 0) - byPos.reduce((n, x) => n + x.n, 0);
        return (
          <View key={side} style={{ gap: 2 }}>
            <SBText style={{ fontSize: 16, fontWeight: '800', color: p.team, marginBottom: 4 }}>{names[side]}</SBText>
            {head(t('score.box.batters'), ['pos', 'ab', 'h', 'rbi', 'hr', 'e'].map((k) => t(`score.box.${k}`)))}
            {batters.map((b, i) => (
              <View key={`${b.slot}-${i}`} style={styles.row}>
                <SBText numberOfLines={2} style={[styles.name, b.sub && { paddingLeft: 14, color: p.dim }]}>
                  {b.sub ? '' : `${b.slot + 1}. `}
                  {label(b.pid)}
                </SBText>
                {cells([[b.entry?.toUpperCase(), ...b.pos].filter(Boolean).join('-') || (b.sub || isSlot(b.pid) ? '–' : t('sandlot.eh')), b.ab, b.h, b.rbi, b.hr, b.e])}
              </View>
            ))}
            {byPos.length ? (
              <SBText dim style={{ fontSize: 12, paddingTop: 4 }}>
                {t('score.box.errByPos', { list: byPos.map((x) => `${t(`score.fielder.${x.pos}`)} ${x.n}`).join(t('score.box.listSep')) })}
              </SBText>
            ) : null}
            {unknown > 0 ? (
              <SBText dim style={{ fontSize: 12, paddingTop: 4 }}>
                {t('score.box.errNoFielder', { n: unknown })}
              </SBText>
            ) : null}
            <View style={{ height: 8 }} />
            {head(t('score.box.pitchers'), ['ip', 'k', 'bb', 'r', 'er'].map((k) => t(`score.box.${k}`)))}
            {pitchers.map((p) => (
              <View key={p.pid} style={styles.row}>
                <SBText numberOfLines={1} style={styles.name}>
                  {label(p.pid)}
                </SBText>
                {cells([ip(p.o), p.k, p.bb, p.r, p.er])}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  head: { borderBottomWidth: 1 },
  h: { fontSize: 12 },
  name: { flex: 1, paddingRight: 4 },
  cell: { width: 36, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pos: { width: 54 },
});

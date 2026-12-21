import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Section } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n';
import { playerLabel, type GameContext } from '@/lib/scoring/data';
import type { GameState, Side } from '@/lib/scoring/engine';
import { aggregate, decisions, ip, reliefs } from '@/lib/scoring/stats';

// 比賽總結：勝敗投、救援／中繼、全壘打，以及雙方的打擊與投球成績
export function GameSummary({ ctx, state }: { ctx: GameContext; state: GameState }) {
  const { t } = useI18n();
  const theme = useTheme();
  const label = (id: string | null | undefined) => playerLabel(ctx.players, id);
  const d = decisions(state);
  const rel = reliefs(state);
  const hrs = state.plays.filter((p) => p.k === 'hr' && p.batter).map((p) => label(p.batter));
  const totals = aggregate([{ id: ctx.game.id, teams: ['0', '1'], state, final: true }]);
  const names: [string, string] = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];

  const sideRows = (side: Side) => {
    const team = state.teams[side];
    const batters = team.lu.filter((id) => (totals.get(id)?.bat.pa ?? 0) > 0);
    const pitchers = [...new Set(state.plays.filter((p) => p.bat !== side && p.pitcher).map((p) => p.pitcher!))].filter((id) => state.teams[side].lu.includes(id) || team.pit === id);
    return { batters, pitchers };
  };

  const cell = (v: string | number, w = 34) => (
    <ThemedText type="small" style={[styles.cell, { width: w }]}>
      {v}
    </ThemedText>
  );

  return (
    <Section title={t('games.summary')}>
      <Card>
        {d ? <ThemedText type="smallBold">{t('games.decisions', { w: label(d.w), l: label(d.l) })}</ThemedText> : null}
        {rel.map((r) => (
          <ThemedText key={r.pid + r.t} type="small">
            {t(r.t === 'sv' ? 'games.save' : 'games.hold', { name: label(r.pid) })}
          </ThemedText>
        ))}
        {hrs.length ? <ThemedText type="small">{t('games.homeRuns', { list: hrs.join(', ') })}</ThemedText> : null}
      </Card>
      {([0, 1] as const).map((side) => {
        const { batters, pitchers } = sideRows(side);
        return (
          <Card key={side}>
            <ThemedText type="headline">{names[side]}</ThemedText>
            <View style={[styles.row, { borderBottomColor: theme.border }]}>
              <ThemedText type="smallBold" style={styles.name}>
                {t('games.batting')}
              </ThemedText>
              {cell(t('score.stat.ab'))}
              {cell(t('playerStats.h'))}
              {cell(t('score.stat.rbi'))}
              {cell(t('playerStats.bb'))}
              {cell(t('playerStats.k'))}
            </View>
            {batters.map((id) => {
              const b = totals.get(id)!.bat;
              return (
                <View key={id} style={styles.row}>
                  <ThemedText type="small" numberOfLines={1} style={styles.name}>
                    {label(id)}
                  </ThemedText>
                  {cell(b.ab)}
                  {cell(b.h)}
                  {cell(b.rbi)}
                  {cell(b.bb)}
                  {cell(b.k)}
                </View>
              );
            })}
            <View style={[styles.row, { borderBottomColor: theme.border, marginTop: 8 }]}>
              <ThemedText type="smallBold" style={styles.name}>
                {t('games.pitching')}
              </ThemedText>
              {cell(t('score.stat.ip'))}
              {cell(t('score.stat.h'))}
              {cell(t('score.stat.r'))}
              {cell(t('score.stat.bb'))}
              {cell(t('score.stat.k'))}
            </View>
            {pitchers.map((id) => {
              const p = totals.get(id)!.pit;
              return (
                <View key={id} style={styles.row}>
                  <ThemedText type="small" numberOfLines={1} style={styles.name}>
                    {label(id)}
                  </ThemedText>
                  {cell(ip(p.o))}
                  {cell(p.h)}
                  {cell(p.r)}
                  {cell(p.bb)}
                  {cell(p.k)}
                </View>
              );
            })}
          </Card>
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, borderBottomWidth: 0 },
  name: { flex: 1 },
  cell: { textAlign: 'center', fontVariant: ['tabular-nums'] },
});

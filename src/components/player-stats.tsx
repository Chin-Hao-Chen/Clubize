import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Empty, Segmented, T } from '@/components/ui';
import { usePlayerStats } from '@/data/queries';
import type { BattingLine, PitchingLine, SeasonStats } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { currentSeason } from '@/lib/dates';
import {
  battingAverage,
  careerTotals,
  era,
  formatFixed,
  formatRate,
  inningsPitched,
  onBasePct,
  ops,
  whip,
} from '@/lib/stats';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

/** Baseball module: batting and pitching for this season and the player's career. */
export function BaseballPlayerStats({ playerId }: { playerId: string }) {
  const { t } = useLang();
  const stats = usePlayerStats(playerId);
  const [tab, setTab] = useState<'season' | 'career'>('season');
  if (stats.isLoading) return null;
  const seasons = stats.data ?? [];
  const thisSeason = currentSeason();
  const season = seasons.find((s) => s.season === thisSeason);
  const career = careerTotals(seasons);

  return (
    <>
      <Segmented
        options={[
          { key: 'season', label: t('player.season', { year: thisSeason }) },
          { key: 'career', label: t('player.career') },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'season' ? (
        season ? (
          <>
            {season.batting ? <BattingTiles b={season.batting} /> : null}
            {season.pitching ? <PitchingTiles p={season.pitching} /> : null}
          </>
        ) : (
          <Card><Empty text={t('player.noStats')} /></Card>
        )
      ) : seasons.length ? (
        <>
          {career.batting ? <BattingTable seasons={seasons} total={career.batting} /> : null}
          {career.pitching ? <PitchingTable seasons={seasons} total={career.pitching} /> : null}
        </>
      ) : (
        <Card><Empty text={t('player.noStats')} /></Card>
      )}

      {seasons.length ? null : <T variant="caption">{t('player.statsNote')}</T>}
    </>
  );
}

function Tiles({ title, items }: { title: string; items: [string, string][] }) {
  const { colors } = useTheme();
  return (
    <Card>
      <T variant="heading">{title}</T>
      <View style={styles.tiles}>
        {items.map(([label, value]) => (
          <View key={label} style={[styles.tile, { backgroundColor: colors.line2 }]}>
            <T variant="title">{value}</T>
            <T variant="caption">{label}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function BattingTiles({ b }: { b: BattingLine }) {
  const { t } = useLang();
  return (
    <Tiles
      title={t('player.batting')}
      items={[
        [t('stats.avg'), formatRate(battingAverage(b))],
        [t('stats.obp'), formatRate(onBasePct(b))],
        [t('stats.ops'), formatRate(ops(b))],
        [t('stats.g'), String(b.g)],
        [t('stats.h'), String(b.h)],
        [t('stats.hr'), String(b.hr)],
        [t('stats.rbi'), String(b.rbi)],
        [t('stats.sb'), String(b.sb)],
      ]}
    />
  );
}

function PitchingTiles({ p }: { p: PitchingLine }) {
  const { t } = useLang();
  return (
    <Tiles
      title={t('player.pitching')}
      items={[
        [t('stats.era'), formatFixed(era(p))],
        [t('stats.whip'), formatFixed(whip(p))],
        [t('stats.ip'), inningsPitched(p.outs)],
        [t('stats.wl'), `${p.w}–${p.l}`],
        [t('stats.k'), String(p.so)],
        [t('stats.g'), String(p.g)],
      ]}
    />
  );
}

/** Horizontally scrollable stat table: one row per season plus a bold total row. */
function StatTable({ title, columns, rows }: { title: string; columns: string[]; rows: { key: string; cells: string[]; bold?: boolean }[] }) {
  const { colors } = useTheme();
  const cell = (text: string, i: number, bold?: boolean, header?: boolean) => (
    <Text
      key={i}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
      style={[
        styles.cell,
        i === 0 && styles.firstCell,
        { color: header ? colors.muted : colors.ink, fontWeight: bold || header ? '700' : '400' },
      ]}>
      {text}
    </Text>
  );
  return (
    <Card>
      <T variant="heading">{title}</T>
      {/* 一個畫面放得下整張表：第一欄稍寬，其餘平分 */}
      <View>
        <View style={[styles.tr, { borderBottomColor: colors.line }]}>{columns.map((c, i) => cell(c, i, false, true))}</View>
        {rows.map((r) => (
          <View key={r.key} style={[styles.tr, { borderBottomColor: colors.line2 }]}>
            {r.cells.map((c, i) => cell(c, i, r.bold))}
          </View>
        ))}
      </View>
    </Card>
  );
}

function BattingTable({ seasons, total }: { seasons: SeasonStats[]; total: BattingLine }) {
  const { t } = useLang();
  // Seven columns fit a phone width; AB, SB and OPS are on the season tiles.
  const line = (b: BattingLine) => [b.g, b.h, b.hr, b.rbi].map(String).concat(formatRate(battingAverage(b)), formatRate(onBasePct(b)));
  return (
    <StatTable
      title={t('player.batting')}
      columns={[t('player.seasonCol'), t('stats.g'), t('stats.h'), t('stats.hr'), t('stats.rbi'), t('stats.avg'), t('stats.obp')]}
      rows={[
        ...seasons.filter((s) => s.batting).map((s) => ({ key: String(s.season), cells: [String(s.season), ...line(s.batting!)] })),
        { key: 'total', cells: [t('player.total'), ...line(total)], bold: true },
      ]}
    />
  );
}

function PitchingTable({ seasons, total }: { seasons: SeasonStats[]; total: PitchingLine }) {
  const { t } = useLang();
  const line = (p: PitchingLine) => [String(p.g), inningsPitched(p.outs), `${p.w}–${p.l}`, String(p.so), formatFixed(era(p)), formatFixed(whip(p))];
  return (
    <StatTable
      title={t('player.pitching')}
      columns={[t('player.seasonCol'), t('stats.g'), t('stats.ip'), t('stats.wl'), t('stats.k'), t('stats.era'), t('stats.whip')]}
      rows={[
        ...seasons.filter((s) => s.pitching).map((s) => ({ key: String(s.season), cells: [String(s.season), ...line(s.pitching!)] })),
        { key: 'total', cells: [t('player.total'), ...line(total)], bold: true },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: '23%', flexGrow: 1, borderRadius: radius.md, padding: space.sm, alignItems: 'center', gap: 2 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, minWidth: 0, paddingVertical: 8, paddingLeft: 4, textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'] },
  firstCell: { flex: 1.3, paddingLeft: 0, textAlign: 'left' },
});


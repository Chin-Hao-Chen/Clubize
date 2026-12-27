import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { ChoiceChips } from '@/components/form';
import { Card, Empty, ErrorView, Loading, Screen, Segmented, T } from '@/components/ui';
import { useClubPlayers, useClubStats, usePlayers, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { currentSeason } from '@/lib/dates';
import { BATTING_COLUMNS, battingBoard, PITCHING_COLUMNS, pitchingBoard, sortBoard, type BoardRow, type Column } from '@/lib/leaderboard';
import { useTheme } from '@/theme/ThemeProvider';

type Kind = 'batting' | 'pitching';

/** 紀錄分頁：全俱樂部的打擊與投球成績，可選球隊、今年或生涯，點欄位排序。 */
export default function RecordsScreen() {
  const { t, t2 } = useLang();
  const [kind, setKind] = useState<Kind>('batting');
  const [team, setTeam] = useState('all');
  const [period, setPeriod] = useState<'season' | 'career'>('season');
  const teams = useTeams();
  const everyone = useClubPlayers();
  // 選了某一隊就讀那一隊的名單，才會是那一隊的背號
  const ofTeam = usePlayers(team === 'all' ? null : team);
  const stats = useClubStats();
  const roster = team === 'all' ? everyone : ofTeam;
  const error = teams.error ?? roster.error ?? stats.error;
  const refetch = () => {
    teams.refetch();
    roster.refetch();
    stats.refetch();
  };
  // 比賽定案後回到這一頁要看到新成績
  const { refetch: refetchStats } = stats;
  useFocusEffect(useCallback(() => void refetchStats(), [refetchStats]));

  if (error) return <ErrorView error={error} onRetry={refetch} />;
  if (teams.isLoading || everyone.isLoading || stats.isLoading) return <Loading />;
  const active = (teams.data ?? []).filter((x) => !x.archived);
  const year = currentSeason();
  const when = period === 'season' ? year : 'career';
  const players = roster.data ?? [];

  return (
    <Screen onRefresh={refetch}>
      <Segmented<Kind>
        options={[{ key: 'batting', label: t2('records.batting') }, { key: 'pitching', label: t2('records.pitching') }]}
        value={kind}
        onChange={setKind}
      />
      {active.length > 1 ? (
        <ChoiceChips options={[{ key: 'all', label: t('schedule.allTeams') }, ...active.map((x) => ({ key: x.id, label: x.name }))]} value={team} onChange={setTeam} />
      ) : null}
      <ChoiceChips
        options={[{ key: 'season', label: t('player.season', { year }) }, { key: 'career', label: t('player.career') }]}
        value={period}
        onChange={setPeriod}
      />
      {roster.isLoading ? null : kind === 'batting' ? (
        <Board key="batting" rows={battingBoard(players, stats.data ?? {}, when)} columns={BATTING_COLUMNS} initial="avg" />
      ) : (
        <Board key="pitching" rows={pitchingBoard(players, stats.data ?? {}, when)} columns={PITCHING_COLUMNS} initial="era" />
      )}
    </Screen>
  );
}

function Board<L>({ rows, columns, initial }: { rows: BoardRow<L>[]; columns: Column<L>[]; initial: string }) {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const first = columns.find((c) => c.key === initial)!;
  const [sort, setSort] = useState({ column: first, desc: first.desc });

  if (!rows.length) {
    return (
      <>
        <Card><Empty text={t('player.noStats')} /></Card>
        <T variant="caption">{t('player.statsNote')}</T>
      </>
    );
  }
  const tap = (c: Column<L>) => setSort((s) => ({ column: c, desc: s.column.key === c.key ? !s.desc : c.desc }));

  return (
    <>
      <Card style={styles.card}>
        <View style={[styles.tr, { borderBottomColor: colors.line }]}>
          <View style={styles.name} />
          {columns.map((c) => {
            const on = c.key === sort.column.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => tap(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={on ? t2(sort.desc ? 'records.sortedDesc' : 'records.sortedAsc', { column: t(c.label) }) : t(c.label)}
                style={styles.head}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.headText, { color: on ? colors.ink : colors.muted, borderBottomColor: on ? colors.lamp : 'transparent' }]}>
                  {t(c.label)}
                </Text>
                <Text style={[styles.arrow, { color: on ? colors.ink : 'transparent' }]}>{sort.desc ? '▼' : '▲'}</Text>
              </Pressable>
            );
          })}
        </View>
        {sortBoard(rows, sort.column, sort.desc).map(({ player: p, line }) => (
          <Pressable
            key={p.id}
            onPress={() => openPlayer(p.id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tr, { borderBottomColor: colors.line2 }, pressed && { opacity: 0.6 }]}>
            {/* 上下留白放在外層：放在文字上時，太長的名字會露出被截掉的第三行 */}
            <View style={styles.name}>
              <Text numberOfLines={2} style={[styles.nameText, { color: colors.ink }]}>
                {[p.jerseyNumber ? `#${p.jerseyNumber}` : null, `${p.firstName} ${p.lastName}`.trim()].filter(Boolean).join(' ')}
              </Text>
            </View>
            {columns.map((c) => (
              <Text key={c.key} numberOfLines={1} style={[styles.cell, { color: colors.ink, fontWeight: c.key === sort.column.key ? '700' : '400' }]}>
                {c.format(line)}
              </Text>
            ))}
          </Pressable>
        ))}
      </Card>
      <T variant="caption">{t2('records.hint')}</T>
    </>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 4, paddingHorizontal: 12, gap: 0 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { flex: 2.1, minWidth: 0, paddingVertical: 8 },
  nameText: { fontSize: 13, fontWeight: '600' },
  head: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  headText: { fontSize: 12, fontWeight: '700', borderBottomWidth: 2, paddingBottom: 2, textAlign: 'right' },
  arrow: { fontSize: 8, lineHeight: 10 },
  cell: { flex: 1, minWidth: 0, textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'] },
});

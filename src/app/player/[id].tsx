import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PlayerLinks } from '@/components/player-links';
import { ThemedText } from '@/components/themed-text';
import { Card, EmptyState, ErrorText, Screen, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { attendanceRate } from '@/lib/calendar';
import { avg, era, fmt2, fmt3, ip, obp, ops, slg, whip, type Batting, type Pitching } from '@/lib/scoring/stats';
import { totalsFrom, type StatRow } from '@/lib/scoring/totals';
import { supabase } from '@/lib/supabase';
import { fullName } from '@/lib/teams';
import { must, useLoad } from '@/lib/use-load';

// 球員頁：本季（日曆年度）與生涯的打擊、投球數據（只算每場的正式記錄）
export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const year = new Date().getFullYear();
  const { data, error } = useLoad(async () => {
    const player = await must<{ first_name: string; last_name: string }>(supabase.from('players').select('first_name, last_name').eq('id', id).single());
    const [rows, att] = await Promise.all([
      must<StatRow[]>(supabase.from('player_season_stats').select('stat, total, year').eq('player_id', id)),
      must<{ expected: number; present: number }[]>(supabase.from('player_attendance').select('expected, present').eq('player_id', id).eq('year', year)),
    ]);
    return { name: fullName(player), season: totalsFrom(rows.filter((r) => r.year === year)), career: totalsFrom(rows), att: att[0] ?? null };
  }, [id]);

  const block = (title: string, x: { bat: Batting; pit: Pitching }) => (
    <Section title={title}>
      {x.bat.g === 0 && x.pit.g === 0 ? (
        <EmptyState icon="stats-chart-outline" text={t('playerStats.none')} />
      ) : (
        <>
          {x.bat.g > 0 ? (
            <Card>
              <ThemedText type="smallBold">
                {t('playerStats.batting')} · {t('playerStats.games', { n: x.bat.g })}
              </ThemedText>
              <Cells
                cells={[
                  [t('playerStats.avg'), fmt3(avg(x.bat))],
                  [t('playerStats.obp'), fmt3(obp(x.bat))],
                  [t('playerStats.slg'), fmt3(slg(x.bat))],
                  [t('playerStats.ops'), fmt3(ops(x.bat))],
                ]}
              />
              <Cells
                cells={[
                  [t('playerStats.ab'), x.bat.ab],
                  [t('playerStats.h'), x.bat.h],
                  [t('playerStats.hr'), x.bat.hr],
                  [t('playerStats.rbi'), x.bat.rbi],
                  [t('playerStats.r'), x.bat.r],
                  [t('playerStats.sb'), x.bat.sb],
                ]}
              />
            </Card>
          ) : null}
          {x.pit.g > 0 ? (
            <Card>
              <ThemedText type="smallBold">
                {t('playerStats.pitching')} · {t('playerStats.games', { n: x.pit.g })}
              </ThemedText>
              <Cells
                cells={[
                  [t('playerStats.era'), fmt2(era(x.pit))],
                  [t('playerStats.whip'), fmt2(whip(x.pit))],
                  [t('playerStats.ip'), ip(x.pit.o)],
                ]}
              />
              <Cells
                cells={[
                  [t('playerStats.w'), x.pit.w],
                  [t('playerStats.l'), x.pit.l],
                  [t('playerStats.sv'), x.pit.sv],
                  [t('playerStats.k'), x.pit.k],
                  [t('playerStats.bb'), x.pit.bb],
                ]}
              />
            </Card>
          ) : null}
        </>
      )}
    </Section>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: data?.name ?? '' }} />
      <ErrorText message={error} />
      {data ? (
        <Section title={t('event.rateTitle', { year })}>
          {data.att && data.att.expected > 0 ? (
            <Card>
              <Cells
                cells={[
                  [t('event.rate'), `${attendanceRate(data.att.expected, data.att.present)}%`],
                  [t('event.present'), data.att.present],
                  [t('event.expected'), data.att.expected],
                ]}
              />
            </Card>
          ) : (
            <EmptyState icon="checkbox-outline" text={t('event.noRate')} />
          )}
        </Section>
      ) : null}
      {data ? block(`${t('playerStats.season')} ${year}`, data.season) : null}
      {data ? block(t('playerStats.career'), data.career) : null}
      {id ? <PlayerLinks playerId={id} /> : null}
    </Screen>
  );
}

function Cells({ cells }: { cells: [string, string | number][] }) {
  return (
    <View style={styles.cells}>
      {cells.map(([l, v]) => (
        <View key={l} style={{ flex: 1, alignItems: 'center' }}>
          <ThemedText style={{ fontSize: 20, lineHeight: 24, fontWeight: 900 }}>{v}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
            {l}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ cells: { flexDirection: 'row', paddingVertical: 6 } });

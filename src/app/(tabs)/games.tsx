import { router } from 'expo-router';

import { Button, EmptyState, ErrorText, ListItem, Pill, Screen, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useClubs } from '@/lib/clubs';
import { canCoach } from '@/lib/roles';
import { GAME_LIST_SELECT, type GameRow } from '@/lib/scoring/data';
import { supabase } from '@/lib/supabase';
import { loadTeams } from '@/lib/teams';
import { formatDateTime, must, useLoad } from '@/lib/use-load';

type Row = GameRow & { records: { status: string; home_score: number | null; away_score: number | null }[] };

// 比賽列表：進行中、預定、已結束
export default function GamesScreen() {
  const { t, locale } = useI18n();
  const { current } = useClubs();
  const clubId = current?.id ?? null;
  const coach = canCoach(current?.role);

  const { data, error } = useLoad(async () => {
    if (!clubId) return { games: [] as Row[], hasTeams: false };
    const teams = await loadTeams(clubId);
    if (!teams.length) return { games: [] as Row[], hasTeams: false };
    const ids = teams.map((x) => x.id).join(',');
    const games = await must<Row[]>(
      supabase
        .from('games')
        .select(GAME_LIST_SELECT)
        .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`)
        .neq('status', 'cancelled')
        .order('starts_at', { ascending: false })
        .limit(100),
    );
    return { games, hasTeams: true };
  }, [clubId]);

  // 比分：正式結果優先，其次是已完成的記錄
  const score = (g: Row) => {
    if (g.home_score !== null && g.away_score !== null) return `${g.away_score}–${g.home_score}`;
    const r = g.records.find((x) => x.status === 'final');
    return r ? `${r.away_score}–${r.home_score}` : null;
  };
  const statusOf = (g: Row) => (g.status === 'final' || g.records.some((r) => r.status === 'final') ? 'final' : g.status);
  const groups = (['live', 'scheduled', 'final'] as const).map((s) => ({ s, list: (data?.games ?? []).filter((g) => statusOf(g) === s) }));
  const titles = { live: t('games.live'), scheduled: t('games.upcoming'), final: t('games.finished') };

  return (
    <Screen title={t('tabs.games')} tab>
      <ErrorText message={error} />
      {coach && data?.hasTeams ? <Button icon="add" label={t('games.create')} onPress={() => router.push({ pathname: '/event/edit', params: { kind: 'game' } })} /> : null}
      {data && !data.hasTeams ? <EmptyState icon="shirt-outline" text={t('games.needTeam')} /> : null}
      {data?.hasTeams && !data.games.length ? <EmptyState icon="baseball-outline" text={t('games.none')} /> : null}
      {groups.map(({ s, list }) =>
        list.length ? (
          <Section key={s} title={titles[s]}>
            {list.map((g) => (
              <ListItem
                key={g.id}
                title={t('games.vs', { away: g.away?.name ?? '?', home: g.home?.name ?? '?' })}
                subtitle={[g.kind === 'official' ? t('games.official') : null, g.competition, formatDateTime(g.starts_at, locale)].filter(Boolean).join(' · ')}
                href={{ pathname: '/game/[id]', params: { id: g.id } }}
                trailing={s === 'live' ? <Pill label={t('games.live')} tone="accent" dot /> : score(g) ? <Pill label={score(g)!} /> : undefined}
              />
            ))}
          </Section>
        ) : null,
      )}
    </Screen>
  );
}

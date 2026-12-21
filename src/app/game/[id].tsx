import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Loading } from '@/components/ui';
import { BoxScore } from '@/components/scoring/box-score';
import { Diamond, LineScore, SBButton, SBText, Scoreboard, useSB } from '@/components/scoring/board';
import { LineupSetup } from '@/components/scoring/lineup-setup';
import { PlayLog } from '@/components/scoring/play-log';
import { pitcherLine, Scorer } from '@/components/scoring/scorer';
import { GameSummary } from '@/components/scoring/summary';
import { ConfirmButton } from '@/components/v2/confirm-button';
import { RequireRepo, useRepo } from '@/data/DataProvider';
import { useMe } from '@/data/queries';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n/v2';
import { formatDayMonth, formatTime } from '@/lib/dates';
import { canCoach } from '@/lib/roles';
import { playerLabel, useGameFeed } from '@/lib/scoring/data';
import { battingSide, currentBatter, fieldingSide, pitcherOf, snapshot } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';

type Tab = 'log' | 'box';

/** 比賽頁（計分板風）：記分員看到賽前名單或記分畫面；其他人看即時比分、文字紀錄或攻守紀錄表、賽後總結。 */
function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const repo = useRepo();
  const me = useMe();
  const p = useSB();
  const theme = useTheme();
  const feed = useGameFeed(id, repo.clubId, (n) => t('games.batter', { n }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('log');
  const ctx = feed.ctx;
  const st = feed.state;
  const rec = ctx?.record ?? null;
  const myId = me.data?.userId;
  const coach = canCoach(me.data?.role);

  const isScorer = !!rec && rec.status === 'live' && rec.scorer_user_id === myId;
  const scoring = isScorer && !!ctx?.lineups;
  const settingUp = !!ctx && isScorer && !ctx.lineups;
  // 剛剛還在記分、現在記分權被別人接手：告訴原記錄員
  const wasScorer = useRef(false);
  const [takenOver, setTakenOver] = useState(false);
  useEffect(() => {
    if (isScorer) wasScorer.current = true;
    else if (wasScorer.current && rec?.status === 'live') setTakenOver(true);
  }, [isScorer, rec?.status]);

  if (!ctx) {
    if (feed.error) return <View style={[styles.page, styles.pad, { backgroundColor: p.bg }]}><SBText style={{ color: p.out }}>{feed.error}</SBText></View>;
    return <Loading />;
  }

  async function call(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(e.message);
    await feed.reload();
  }

  const names: [string, string] = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];
  const status = rec?.status === 'final' ? 'final' : ctx.game.status;
  const meta = [ctx.game.kind === 'official' ? t('games.official') : t('games.friendly'), ctx.game.competition, `${formatDayMonth(ctx.game.starts_at, lang)} ${formatTime(ctx.game.starts_at, lang)}`]
    .filter(Boolean)
    .join(' · ');
  const notice = (text: string) => (
    <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }]}>
      <SBText>{text}</SBText>
    </View>
  );

  return (
    <ScrollView style={[styles.page, { backgroundColor: settingUp ? theme.background : p.bg }]} contentContainerStyle={[styles.pad, { gap: 14 }]}>
      <Stack.Screen options={{ title: t('games.vs', { away: names[0], home: names[1] }), headerStyle: { backgroundColor: p.bg }, headerTintColor: p.text }} />
      <SBText dim={!settingUp} style={[{ textAlign: 'center', fontSize: 13 }, settingUp && { color: theme.textSecondary }]}>
        {meta}
      </SBText>
      {error || feed.error ? <SBText style={{ color: p.out }}>{error ?? feed.error}</SBText> : null}
      {takenOver && !isScorer ? notice(t('games.takenOver')) : null}

      {/* 還沒開始記分 */}
      {!rec ? (
        <>
          <Scoreboard names={names} score={[ctx.game.away_score ?? 0, ctx.game.home_score ?? 0]} snap={snapshot(emptySnapState)} status={t(`gameStatus.${status}`)} />
          {ctx.game.status !== 'scheduled' ? null : ctx.ourTeamId && coach ? (
            <View style={styles.row}>
              <SBButton variant="primary" height={56} label={t('games.startScoring')} busy={busy} onPress={() => call(() => supabase.rpc('start_record', { p_game_id: id, p_team_id: ctx.ourTeamId }))} />
            </View>
          ) : (
            notice(t('games.notStarted'))
          )}
        </>
      ) : null}

      {/* 別人正在記：教練可以接手 */}
      {rec && rec.status === 'live' && rec.scorer_user_id !== myId && coach ? (
        <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, { gap: 8 }]}>
          <SBText>{t('games.scoredByOther')}</SBText>
          <SBText dim>{t('games.takeOverWarn')}</SBText>
          <ConfirmButton label={t('games.takeOver')} busy={busy} onConfirm={() => call(() => supabase.rpc('take_over_record', { p_record_id: rec.id }))} />
        </View>
      ) : null}

      {/* 賽前名單 */}
      {settingUp ? (
        <>
          <SBText style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>{t('score.lineupTitle')}</SBText>
          <LineupSetup ctx={ctx} onStarted={feed.reload} />
        </>
      ) : null}

      {/* 記分員還在排先發名單 */}
      {rec && rec.status === 'live' && !ctx.lineups && !isScorer ? notice(t('games.lineupsBeingSet')) : null}

      {/* 記分 */}
      {scoring ? <Scorer key={rec!.id} ctx={ctx} onDone={feed.reload} /> : null}

      {/* 觀看與總結 */}
      {st && !scoring ? (
        <>
          <Scoreboard names={names} score={st.score} snap={snapshot(st)} status={status === 'final' || st.over ? t('gameStatus.final') : null} />
          {status === 'live' && !st.over ? (
            <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <Diamond bases={st.bases.map((b) => b !== null)} labels={st.bases.map((b) => (b === null ? null : String(b + 1)))} />
              <View style={{ flex: 1, gap: 6 }}>
                <SBText>
                  <SBText dim>{t('score.atBat')} </SBText>
                  {playerLabel(ctx.players, currentBatter(st))}
                </SBText>
                <SBText>
                  <SBText dim>{t('score.pitching')} </SBText>
                  {playerLabel(ctx.players, pitcherOf(st, fieldingSide(st)))}
                  <SBText dim> · {t('score.pitches')} {pitcherLine(st, pitcherOf(st, fieldingSide(st))).pc}</SBText>
                </SBText>
                <SBText dim style={{ fontSize: 12 }}>
                  {t(st.top ? 'score.top' : 'score.bottom', { n: st.inning })} · {names[battingSide(st)]}
                </SBText>
              </View>
            </View>
          ) : null}
          <LineScore names={names} snap={snapshot(st)} score={st.score} innings={st.innings} final={status === 'final'} />
          {status === 'final' || st.over ? <GameSummary ctx={ctx} state={st} /> : null}
          <View style={[styles.tabs, { backgroundColor: p.panel, borderColor: p.line }]} accessibilityRole="tablist">
            {(['log', 'box'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={[styles.tab, tab === k && { backgroundColor: p.lamp }]}>
                <SBText style={[{ fontWeight: '700' }, tab === k && { color: '#0A0A0A' }]}>{t(k === 'log' ? 'games.playByPlay' : 'games.boxScore')}</SBText>
              </Pressable>
            ))}
          </View>
          {tab === 'log' ? <PlayLog log={st.log} players={ctx.players} limit={status === 'final' ? 500 : 40} /> : <BoxScore ctx={ctx} state={st} />}
        </>
      ) : null}
    </ScrollView>
  );
}

// 還沒開始記分時的空白計分板
const emptySnapState = { inning: 1, top: true, outs: 0, balls: 0, strikes: 0, bases: [null, null, null], runs: [[], []], hits: [0, 0], errors: [0, 0], over: false } as unknown as Parameters<typeof snapshot>[0];

const styles = StyleSheet.create({
  page: { flex: 1 },
  pad: { padding: 14, paddingBottom: 48 },
  row: { flexDirection: 'row', gap: 8 },
  panel: { borderWidth: 1, borderRadius: 14, padding: 12 },
  tabs: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: 12, borderWidth: 1 },
  tab: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});

export default function GameRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <GameScreen />
    </RequireRepo>
  );
}

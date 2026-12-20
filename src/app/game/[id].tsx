import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ConfirmButton } from '@/components/confirm-button';
import { CountDots, Diamond, LineScore } from '@/components/scoring/board';
import { LineupSetup } from '@/components/scoring/lineup-setup';
import { PlayLog } from '@/components/scoring/play-log';
import { Scorer } from '@/components/scoring/scorer';
import { GameSummary } from '@/components/scoring/summary';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorText, Pill, Screen, Section } from '@/components/ui';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';
import { canCoach } from '@/lib/roles';
import { playerLabel, useGameFeed } from '@/lib/scoring/data';
import { battingSide, currentBatter, fieldingSide, pitcherOf, snapshot } from '@/lib/scoring/engine';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/use-load';

// 比賽頁：記分員看到賽前確認或記分畫面；其他人看即時比分、文字紀錄與比賽總結
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const { current } = useClubs();
  const me = session?.user.id;
  const coach = canCoach(current?.role);
  const feed = useGameFeed(id, current?.id ?? '', (n) => t('games.batter', { n }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctx = feed.ctx;
  const st = feed.state;
  const rec = ctx?.record ?? null;
  const title = ctx ? t('games.vs', { away: ctx.game.away?.name ?? '?', home: ctx.game.home?.name ?? '?' }) : '';

  async function call(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(e.message);
    await feed.reload();
  }

  const isScorer = !!rec && rec.status === 'live' && rec.scorer_user_id === me;
  const scoring = isScorer && !!ctx?.lineups;
  // 剛剛還在記分、現在記分權被別人接手：告訴原記錄員
  const wasScorer = useRef(false);
  const [takenOver, setTakenOver] = useState(false);
  useEffect(() => {
    if (isScorer) wasScorer.current = true;
    else if (wasScorer.current && rec?.status === 'live') setTakenOver(true);
  }, [isScorer, rec?.status]);
  const status = rec?.status === 'final' ? 'final' : (ctx?.game.status ?? 'scheduled');

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <ErrorText message={error ?? feed.error} />
      {ctx ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Pill label={t(`gameStatus.${status}`)} tone={status === 'live' ? 'accent' : 'neutral'} dot={status === 'live'} />
          <ThemedText type="small" themeColor="textSecondary">
            {[ctx.game.kind === 'official' ? t('games.official') : t('games.friendly'), ctx.game.competition, formatDateTime(ctx.game.starts_at, locale)].filter(Boolean).join(' · ')}
          </ThemedText>
        </View>
      ) : null}

      {takenOver && !isScorer ? (
        <Card>
          <ThemedText type="smallBold">{t('games.takenOver')}</ThemedText>
        </Card>
      ) : null}

      {/* 還沒開始記分 */}
      {ctx && !rec && ctx.ourTeamId ? (
        coach ? (
          <Button icon="create-outline" label={t('games.startScoring')} busy={busy} onPress={() => call(() => supabase.rpc('start_record', { p_game_id: id, p_team_id: ctx.ourTeamId }))} />
        ) : (
          <Card>
            <ThemedText type="small">{t('games.notStarted')}</ThemedText>
          </Card>
        )
      ) : null}

      {/* 別人正在記：教練可以接手 */}
      {ctx && rec && rec.status === 'live' && rec.scorer_user_id !== me && coach ? (
        <Card>
          <ThemedText type="small">{t('games.scoredByOther')}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('games.takeOverWarn')}
          </ThemedText>
          <ConfirmButton label={t('games.takeOver')} busy={busy} onConfirm={() => call(() => supabase.rpc('take_over_record', { p_record_id: rec.id }))} />
        </Card>
      ) : null}

      {/* 賽前確認 */}
      {ctx && isScorer && !ctx.lineups ? (
        <>
          <ThemedText type="headline">{t('score.lineupTitle')}</ThemedText>
          <LineupSetup ctx={ctx} onStarted={feed.reload} />
        </>
      ) : null}

      {/* 記分 */}
      {ctx && scoring ? <Scorer key={rec!.id} ctx={ctx} onDone={feed.reload} /> : null}

      {/* 觀看與總結 */}
      {ctx && st && !scoring ? (
        <Section title={status === 'live' ? t('score.liveTitle') : t('score.log')}>
          <LineScore names={[ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?']} snap={snapshot(st)} score={st.score} innings={st.innings} final={status === 'final'} />
          {status === 'live' && !st.over ? (
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
                <CountDots balls={st.balls} strikes={st.strikes} outs={st.outs} />
                <Diamond size={100} bases={st.bases.map((b) => b !== null)} />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {t(st.top ? 'score.top' : 'score.bottom', { n: st.inning })} · {(battingSide(st) === 0 ? ctx.game.away?.name : ctx.game.home?.name) ?? ''}
              </ThemedText>
              <ThemedText type="smallBold">
                {t('score.atBat')}: {playerLabel(ctx.players, currentBatter(st))} · {t('score.pitching')}: {playerLabel(ctx.players, pitcherOf(st, fieldingSide(st)))}
              </ThemedText>
            </Card>
          ) : null}
          {status === 'final' ? <GameSummary ctx={ctx} state={st} /> : null}
          <PlayLog log={st.log} players={ctx.players} limit={status === 'final' ? undefined : 30} />
        </Section>
      ) : null}
    </Screen>
  );
}

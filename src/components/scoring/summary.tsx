import { View } from 'react-native';

import { SBText } from '@/components/scoring/board';
import { useI18n } from '@/i18n/v2';
import { playerLabel, type GameContext } from '@/lib/scoring/data';
import type { GameState } from '@/lib/scoring/engine';
import { decisions, reliefs } from '@/lib/scoring/stats';

// 比賽總結：勝敗投、救援／中繼、全壘打（雙方成績看攻守紀錄表）
export function GameSummary({ ctx, state }: { ctx: GameContext; state: GameState }) {
  const { t } = useI18n();
  const label = (id: string | null | undefined) => playerLabel(ctx.players, id);
  const d = decisions(state);
  const rel = reliefs(state);
  const hrs = state.plays.filter((p) => p.k === 'hr' && p.batter).map((p) => label(p.batter));
  if (!d && !rel.length && !hrs.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <SBText dim style={{ fontSize: 13 }}>
        {t('games.summary')}
      </SBText>
      {d ? <SBText style={{ fontWeight: '700' }}>{t('games.decisions', { w: label(d.w), l: label(d.l) })}</SBText> : null}
      {rel.map((r) => (
        <SBText key={r.pid + r.t}>{t(r.t === 'sv' ? 'games.save' : 'games.hold', { name: label(r.pid) })}</SBText>
      ))}
      {hrs.length ? <SBText>{t('games.homeRuns', { list: hrs.join(', ') })}</SBText> : null}
    </View>
  );
}

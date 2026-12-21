import { StyleSheet, View } from 'react-native';

import { SBText, useSB } from '@/components/scoring/board';
import { useI18n } from '@/i18n/v2';
import { playerLabel, type RosterPlayer } from '@/lib/scoring/data';
import type { LogEntry } from '@/lib/scoring/engine';

export function useLogText(players: Record<string, RosterPlayer>) {
  const { t } = useI18n();
  return (e: LogEntry): string => {
    const name = (id: string | null) => playerLabel(players, id);
    if (e.kind === 'side') return `— ${t('score.sideRetired')} —`;
    if (e.kind === 'end') return `— ${t('score.ended', { away: e.away, home: e.home })}${e.reason ? ` · ${t(`sandlot.end.${e.reason}`)}` : ''} —`;
    if (e.kind === 'play') {
      const half = t(e.top ? 'score.top' : 'score.bottom', { n: e.inning });
      const runs = e.runs ? `（${t('score.runs', { n: e.runs })}）` : '';
      return `${half}  ${e.batter ? `${name(e.batter)}  ` : ''}${t(`score.plays.${e.k}`)}${runs}`;
    }
    const key = { pit: 'subPit', ph: 'subPh', pr: 'subPr', pos: 'subPos', in: 'subIn' }[e.sub];
    return t(`score.${key}`, { a: name(e.a), b: name(e.b), pos: e.pos ? t(`score.posLong.${e.pos}`) : '' });
  };
}

// 比賽紀錄：新的在最上面（計分板配色）
export function PlayLog({ log, players, limit = 60 }: { log: LogEntry[]; players: Record<string, RosterPlayer>; limit?: number }) {
  const { t } = useI18n();
  const text = useLogText(players);
  const p = useSB();
  const shown = log.slice(0, limit);
  return (
    <View>
      {shown.length === 0 ? (
        <SBText dim style={styles.item}>
          {t('score.noLog')}
        </SBText>
      ) : (
        shown.map((e, i) => (
          <SBText key={`${e.seq}-${i}`} dim={e.kind !== 'play'} style={[styles.item, i > 0 && { borderTopWidth: 1, borderTopColor: p.line }]}>
            {text(e)}
          </SBText>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 8 },
});

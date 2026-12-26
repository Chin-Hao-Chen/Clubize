import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CountDots, Diamond, LineScore, SBButton, ScoreLine, SBText, useSB } from '@/components/scoring/board';
import { PlayLog } from '@/components/scoring/play-log';
import { ThemedText } from '@/components/v2/themed-text';
import { Button, ErrorText, Segmented } from '@/components/v2/ui';
import { Line, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n/v2';
import { playerLabel, useScorer, type GameContext } from '@/lib/scoring/data';
import {
  battingSide,
  currentBatter,
  defaultPlay,
  END_REASONS,
  FIELD_POSITIONS,
  fieldingSide,
  HITS,
  movesValid,
  PLAY_GROUPS,
  playAllowed,
  pitcherOf,
  POSITIONS,
  RULES,
  snapshot,
  type GameState,
  type PlayKey,
  type RunnerMove,
  type Side,
} from '@/lib/scoring/engine';
import { hasSlotPitchers, slotFielderId, slotPitcherIds } from '@/lib/scoring/slots';

type Draft = { k: PlayKey; batter: number | null; runners: RunnerMove[]; fielder?: string | null };
type SubMode = 'pit' | 'oppPit' | 'def' | 'ph' | 'pr' | 'end';

// 投手今天的成績
export function pitcherLine(s: GameState, pid: string | null) {
  const q = { pc: s.pc[pid ?? '_'] ?? 0, o: 0, h: 0, k: 0, bb: 0, r: 0 };
  for (const p of s.plays) {
    if (!pid || p.pitcher !== pid) continue;
    q.o += p.outs;
    q.r += p.runs;
    if (HITS.includes(p.k)) q.h++;
    else if (p.k === 'k' || p.k === 'kd') q.k++;
    else if (p.k === 'bb' || p.k === 'ibb') q.bb++;
  }
  return q;
}

// 打者今天的成績
export function batterLine(s: GameState, pid: string | null) {
  const q = { ab: 0, h: 0, rbi: 0, r: 0, bb: 0, k: 0 };
  for (const p of s.plays) {
    if (pid && p.scored.includes(pid)) q.r++;
    if (!pid || p.batter !== pid) continue;
    q.rbi += p.rbi;
    if (HITS.includes(p.k)) q.h++;
    if (p.k === 'bb' || p.k === 'ibb') q.bb++;
    if (p.k === 'k' || p.k === 'kd') q.k++;
    if (!['bb', 'ibb', 'hbp', 'sf'].includes(p.k)) q.ab++;
  }
  return q;
}

export const inningsPitched = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`;

export function StatCells({ cells }: { cells: [string, string | number][] }) {
  return (
    <View style={styles.cells}>
      {cells.map(([l, v]) => (
        <View key={l} style={{ flex: 1, alignItems: 'center' }}>
          <SBText style={{ fontSize: 20, lineHeight: 24, fontWeight: '900' }}>{v}</SBText>
          <SBText dim style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
            {l}
          </SBText>
        </View>
      ))}
    </View>
  );
}

// 記分畫面（草野球的操作流程）
export function Scorer({ ctx, onDone }: { ctx: GameContext; onDone: () => void }) {
  const { t } = useI18n();
  const sc = useScorer(ctx);
  const p = useSB();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sub, setSub] = useState<SubMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = sc.state;
  if (!s || !sc.ready) return null;

  const names: [string, string] = [ctx.game.away?.name ?? '?', ctx.game.home?.name ?? '?'];
  const label = (id: string | null) => playerLabel(ctx.players, id);
  const bat = battingSide(s);
  const fld = fieldingSide(s);
  const batter = currentBatter(s);
  const pitcher = pitcherOf(s, fld);
  const pl = pitcherLine(s, pitcher);
  const bl = batterLine(s, batter);
  const runners = s.bases.filter((b) => b !== null).length;
  const team = (side: Side) => s.teams[side];
  // 沒有名單的對手：不排代打、代跑與守位，只換投
  const noRoster = (side: Side) => !!ctx.lineups && hasSlotPitchers(ctx.lineups[side]);
  // 替補：還沒上場的人；允許再上場時，被換下的人也可以再用
  const bench = (side: Side) => {
    const tm = team(side);
    return tm.lu.slice(tm.n).filter((id) => (ctx.rules.reentry || !tm.gone.includes(id)) && !(tm.dh && id === tm.pit));
  };

  const press = (k: PlayKey) => {
    const d = defaultPlay(s, k);
    if (d.direct && k !== 'err') sc.push({ t: 'play', k, batter: d.batter, runners: d.runners });
    else setDraft({ k, batter: d.batter, runners: d.runners });
  };

  const finish = async () => {
    setBusy(true);
    const e = await sc.finish();
    setBusy(false);
    if (e === 'offline') setError(t('score.offline', { n: sc.pending }));
    else if (e) setError(e);
    else onDone();
  };

  const group = (title: string, keys: PlayKey[], bg: string, fg: string) => (
    <View style={{ gap: 6 }}>
      <SBText dim style={{ fontSize: 13 }}>
        {title}
      </SBText>
      <View style={styles.grid}>
        {keys.map((k) => {
          const ok = playAllowed(s, k);
          return (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityLabel={t(`score.plays.${k}`)}
              disabled={!ok}
              onPress={() => press(k)}
              style={({ pressed }) => [styles.play, { backgroundColor: bg, opacity: ok ? (pressed ? 0.7 : 1) : 0.3 }]}>
              <SBText style={{ color: fg, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t(`score.plays.${k}`)}</SBText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const pitchButton = (k: 'ball' | 'strike' | 'foul', bg: string, fg: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`score.${k}`)}
      onPress={() => sc.push({ t: 'pitch', k })}
      style={({ pressed }) => [styles.pitch, { backgroundColor: bg, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <SBText style={{ color: fg, fontSize: 22, lineHeight: 28, fontWeight: '900' }}>{t(`score.${k}`)}</SBText>
    </Pressable>
  );

  const syncText = sc.syncError
    ? sc.syncError === 'conflict'
      ? t('score.syncConflict')
      : sc.syncError === 'takenOver'
        ? t('games.takenOver')
        : t('score.syncFailed', { msg: sc.syncError })
    : sc.pending
      ? sc.offline
        ? t('score.offline', { n: sc.pending })
        : t('score.syncing')
      : null;

  return (
    <>
      {/* 精簡比分列：客 3 : 4 主、局數 */}
      <View style={[styles.top, { borderBottomColor: p.line }]}>
        <ScoreLine score={s.score} />
        <SBText style={{ fontSize: 16, fontWeight: '800' }}>{s.over ? t('gameStatus.final') : `${s.inning} ${s.top ? '▲' : '▼'}`}</SBText>
      </View>
      {syncText ? <SBText style={{ color: sc.syncError || sc.offline ? p.out : p.dim, fontSize: 13 }}>{syncText}</SBText> : null}

      {s.over ? (
        <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, { gap: 10 }]}>
          <SBText style={{ fontWeight: '800', fontSize: 16 }}>{t('score.gameOver')}</SBText>
          {s.endReason ? (
            <SBText dim>
              {t(`sandlot.end.${s.endReason}`)}
              {s.score[0] === s.score[1] ? ` · ${t('sandlot.tie')}` : ''}
            </SBText>
          ) : null}
          {error ? <SBText style={{ color: p.out }}>{error}</SBText> : null}
          <View style={styles.row}>
            <SBButton variant="primary" label={t('score.finish')} onPress={finish} busy={busy} height={56} />
          </View>
          <View style={styles.row}>
            <SBButton label={`↶ ${t('score.undo')}`} onPress={sc.undo} />
          </View>
        </View>
      ) : (
        <>
          {/* 壘包與燈號：教練在場邊對照用 */}
          <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, styles.field]}>
            <Diamond size={104} bases={s.bases.map((b) => b !== null)} labels={s.bases.map((b) => (b === null ? null : String(b + 1)))} />
            <View style={{ flex: 1 }}>
              <CountDots balls={s.balls} strikes={s.strikes} outs={s.outs} />
            </View>
          </View>
          <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, { gap: 6 }]}>
            <SBText dim style={{ fontSize: 12 }}>
              {t('score.atBat')} · {names[bat]} · {t('score.order', { n: s.idx[bat] + 1 })}
            </SBText>
            <SBText style={{ fontSize: 18, fontWeight: '800' }}>{label(batter)}</SBText>
            <StatCells
              cells={[
                [t('score.stat.ab'), bl.ab],
                [t('score.stat.batH'), bl.h],
                [t('score.stat.rbi'), bl.rbi],
                [t('score.stat.batR'), bl.r],
                [t('score.stat.bb'), bl.bb],
                [t('score.stat.k'), bl.k],
              ]}
            />
            {noRoster(bat) ? null : (
              <View style={styles.row}>
                <SBButton label={t('score.pinchHit')} disabled={!bench(bat).length} onPress={() => setSub('ph')} height={40} />
                <SBButton label={t('score.pinchRun')} disabled={!bench(bat).length || !runners} onPress={() => setSub('pr')} height={40} />
              </View>
            )}
          </View>
          <View style={styles.row}>
            {pitchButton('ball', p.ballBg, p.ball)}
            {pitchButton('strike', p.strikeBg, p.strikeFg)}
            {pitchButton('foul', p.foulBg, p.text)}
          </View>
          {group(t('score.hits'), PLAY_GROUPS.hit, p.lamp, p.onLamp)}
          {group(t('score.outs'), PLAY_GROUPS.out, p.outBg, p.outFg)}
          {group(t('score.onBase'), PLAY_GROUPS.onbase, p.foulBg, p.text)}
          {group(t('score.running'), PLAY_GROUPS.run, p.runBg, p.runFg)}
          <View style={styles.row}>
            <SBButton label={`↶ ${t('score.undo')}`} onPress={sc.undo} disabled={!sc.canUndo} />
          </View>
          <View style={[styles.panel, { backgroundColor: p.panel, borderColor: p.line }, { gap: 6 }]}>
            <SBText dim style={{ fontSize: 12 }}>
              {t('score.pitching')} · {names[fld]}
            </SBText>
            <SBText style={{ fontSize: 18, fontWeight: '800' }}>{label(pitcher)}</SBText>
            <StatCells
              cells={[
                [t('score.pitches'), pl.pc],
                [t('score.stat.ip'), inningsPitched(pl.o)],
                [t('score.stat.h'), pl.h],
                [t('score.stat.k'), pl.k],
                [t('score.stat.bb'), pl.bb],
                [t('score.stat.r'), pl.r],
              ]}
            />
            <View style={styles.row}>
              {noRoster(fld) ? (
                <SBButton label={t('score.oppPitcher')} onPress={() => setSub('oppPit')} height={40} />
              ) : (
                <>
                  <SBButton label={t('score.changePitcher')} onPress={() => setSub('pit')} height={40} />
                  <SBButton label={t('score.defense')} onPress={() => setSub('def')} height={40} />
                </>
              )}
            </View>
          </View>
          <LineScore names={names} snap={snapshot(s)} score={s.score} innings={s.innings} />
          <View style={styles.row}>
            <SBButton variant="ghost" label={t('sandlot.endEarly')} onPress={() => setSub('end')} />
          </View>
        </>
      )}

      <View style={{ gap: 4 }}>
        <SBText dim style={{ fontSize: 13 }}>
          {t('score.log')}
        </SBText>
        <PlayLog log={s.log} players={ctx.players} limit={20} />
      </View>

      <RunnerSheet draft={draft} state={s} ctx={ctx} onChange={setDraft} onConfirm={(d) => {
        sc.push({ t: 'play', k: d.k, batter: d.batter, runners: d.runners, ...(d.k === 'err' ? { fielder: d.fielder ?? null } : {}) });
        setDraft(null);
      }} />
      <SubSheet mode={sub} state={s} ctx={ctx} bench={bench} onClose={() => setSub(null)} push={(ev) => sc.push(ev)} />
    </>
  );
}

function Sheet({ visible, title, hint, children, onClose }: { visible: boolean; title: string; hint?: string; children: React.ReactNode; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
          <ThemedText type="subtitle">{title}</ThemedText>
          {hint ? (
            <ThemedText type="small" themeColor="textSecondary">
              {hint}
            </ThemedText>
          ) : null}
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// 跑者推進確認：系統預設最常見的結果，記分員只改不一樣的
function RunnerSheet({ draft, state, ctx, onChange, onConfirm }: { draft: Draft | null; state: GameState; ctx: GameContext; onChange: (d: Draft | null) => void; onConfirm: (d: Draft) => void }) {
  const { t } = useI18n();
  if (!draft) return null;
  const bat = battingSide(state);
  const label = (slot: number | null) => playerLabel(ctx.players, slot === null ? null : state.teams[bat].lu[slot]);
  const baseName = (n: number) => [t('score.out'), t('score.first'), t('score.second'), t('score.third'), t('score.scores')][n];
  const opts = (from: number) => [0, ...[1, 2, 3, 4].filter((d) => d >= Math.max(from, 1))];
  const valid = movesValid(draft.batter, draft.runners);
  const fldSide = fieldingSide(state);
  const fld = state.teams[fldSide];
  // 有指定打擊時投手不在打序裡，守位當成 P
  const posOf = (id: string) => fld.def[id] || (fld.dh && id === fld.pit ? 'P' : '');
  // 守方目前在場上的人，依守位排列
  const fielders = fld.lu
    .slice(0, fld.n)
    .concat(fld.dh && fld.pit ? [fld.pit] : [])
    .filter((id) => posOf(id) && posOf(id) !== 'DH')
    .sort((a, b) => POSITIONS.indexOf(posOf(a) as never) - POSITIONS.indexOf(posOf(b) as never));
  // 沒有名單的對手只記守位
  const fielderOptions =
    ctx.lineups && hasSlotPitchers(ctx.lineups[fldSide])
      ? FIELD_POSITIONS.map((pos) => ({ value: slotFielderId(fldSide, pos), label: t(`score.fielder.${pos}`) }))
      : fielders.map((id) => ({ value: id, label: `${posOf(id)} ${playerLabel(ctx.players, id)}` }));
  return (
    <Sheet visible title={t(`score.plays.${draft.k}`)} hint={t('score.sheetHint')} onClose={() => onChange(null)}>
      {draft.k === 'err' ? (
        <View style={{ gap: 6 }}>
          <ThemedText type="smallBold">{t('score.errBy')}</ThemedText>
          <Segmented
            wrap
            options={[...fielderOptions, { value: '', label: t('score.errSkip') }]}
            value={draft.fielder ?? ''}
            onChange={(v) => onChange({ ...draft, fielder: v || null })}
          />
        </View>
      ) : null}
      {RULES[draft.k].pa && draft.batter !== null ? (
        <View style={{ gap: 6 }}>
          <ThemedText type="smallBold">{t('score.batterLine', { name: label(state.idx[bat]) })}</ThemedText>
          <Segmented wrap options={opts(0).map((d) => ({ value: String(d), label: baseName(d) }))} value={String(draft.batter)} onChange={(v) => onChange({ ...draft, batter: Number(v) })} />
        </View>
      ) : null}
      {draft.runners.map((r, i) => (
        <View key={r.base} style={{ gap: 6 }}>
          <ThemedText type="smallBold">{t('score.runnerLine', { base: baseName(r.base), name: label(state.bases[r.base - 1]) })}</ThemedText>
          <Segmented
            wrap
            options={opts(r.base).map((d) => ({ value: String(d), label: d === r.base ? t('score.stays') : baseName(d) }))}
            value={String(r.dest)}
            onChange={(v) => onChange({ ...draft, runners: draft.runners.map((x, j) => (j === i ? { ...x, dest: Number(v) } : x)) })}
          />
        </View>
      ))}
      {!valid ? <ErrorText message={t('score.sameBase')} /> : null}
      <Button label={t('score.confirm')} onPress={() => onConfirm(draft)} disabled={!valid} />
      <Button label={t('score.cancel')} variant="ghost" onPress={() => onChange(null)} />
    </Sheet>
  );
}

type Push = Parameters<ReturnType<typeof useScorer>['push']>[0];

// 換投、守備調度、代打、代跑
function SubSheet({
  mode,
  state,
  ctx,
  bench,
  onClose,
  push,
}: {
  mode: SubMode | null;
  state: GameState;
  ctx: GameContext;
  bench: (s: Side) => string[];
  onClose: () => void;
  push: (ev: Push) => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  if (!mode) return null;
  const label = (id: string | null) => playerLabel(ctx.players, id);
  const side = mode === 'ph' || mode === 'pr' ? battingSide(state) : fieldingSide(state);
  const tm = state.teams[side];
  const bn = bench(side);
  const opts = (ids: string[]) => ids.map((id) => ({ value: id, label: label(id) }));
  const close = () => {
    setEditing(null);
    onClose();
  };
  const empty = (text: string) => (
    <ThemedText type="small" themeColor="textSecondary">
      {text}
    </ThemedText>
  );

  if (mode === 'end') {
    return (
      <Sheet visible title={t('sandlot.endEarly')} hint={t('sandlot.endHint')} onClose={close}>
        <Segmented
          wrap
          options={END_REASONS.map((r) => ({ value: r, label: t(`sandlot.end.${r}`) }))}
          value={null}
          onChange={(reason) => {
            push({ t: 'end', reason });
            close();
          }}
        />
        <Button label={t('score.cancel')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }

  if (mode === 'ph') {
    return (
      <Sheet visible title={t('score.pinchHit')} hint={`${label(tm.lu[state.idx[side]])} → ${t('score.pickSub')}`} onClose={close}>
        {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'ph', side, slot: state.idx[side], pid: id }); close(); }} /> : empty(t('score.noBench'))}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  if (mode === 'pr') {
    return (
      <Sheet visible title={t('score.pinchRun')} hint={t('score.pickRunner')} onClose={close}>
        {state.bases.every((b) => b === null) ? empty(t('score.noRunners')) : null}
        {state.bases.map((slot, i) =>
          slot === null ? null : (
            <View key={i} style={{ gap: 6 }}>
              <ThemedText type="smallBold">{t('score.runnerLine', { base: [t('score.first'), t('score.second'), t('score.third')][i], name: label(tm.lu[slot]) })}</ThemedText>
              {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'pr', side, slot: i + 1, pid: id }); close(); }} /> : empty(t('score.noBench'))}
            </View>
          ),
        )}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  if (mode === 'oppPit') {
    const current = pitcherOf(state, side);
    return (
      <Sheet visible title={t('score.oppPitcher')} hint={t('score.oppPitcherHint')} onClose={close}>
        <Segmented wrap equal options={opts(slotPitcherIds(side))} value={current} onChange={(id) => { if (id !== current) push({ t: 'sub', kind: 'pit', side, pid: id }); close(); }} />
        <Button label={t('score.cancel')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  if (mode === 'pit') {
    const current = pitcherOf(state, side);
    const candidates = tm.lu.filter((id) => id !== current && (ctx.rules.reentry || !tm.gone.includes(id)) && !(tm.dh && tm.lu.indexOf(id) < tm.n));
    return (
      <Sheet visible title={t('score.changePitcher')} hint={t('score.pickPitcher')} onClose={close}>
        {candidates.length ? <Segmented wrap options={opts(candidates)} value={null} onChange={(id) => { push({ t: 'sub', kind: 'pit', side, pid: id }); close(); }} /> : empty(t('score.noBench'))}
        <Button label={t('score.done')} variant="secondary" onPress={close} />
      </Sheet>
    );
  }
  const starters = tm.lu.slice(0, tm.n);
  return (
    <Sheet visible title={t('score.defense')} hint={t('score.pickPosition')} onClose={close}>
      {starters.map((id, n) => (
        <View key={id} style={[{ gap: 8, paddingVertical: 8 }, n < starters.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
          <View style={styles.row}>
            <ThemedText type="smallBold" style={{ flex: 1 }} numberOfLines={1}>
              {n + 1}. {label(id)}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => setEditing(editing === id ? null : id)} style={[styles.posChip, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">{tm.def[id] ? t(`score.pos.${tm.def[id]}`) : t('score.position')}</ThemedText>
            </Pressable>
          </View>
          {editing === id ? (
            <>
              <Segmented wrap equal options={POSITIONS.filter((p) => p !== 'DH' || tm.dh).map((p) => ({ value: p, label: t(`score.posLong.${p}`) }))} value={tm.def[id] || null} onChange={(p) => { push({ t: 'sub', kind: 'pos', side, pid: id, pos: p }); setEditing(null); }} />
              {bn.length ? <Segmented wrap options={opts(bn)} value={null} onChange={(b) => { push({ t: 'sub', kind: 'in', side, out: id, in: b }); setEditing(null); }} /> : null}
            </>
          ) : null}
        </View>
      ))}
      <Button label={t('score.done')} variant="secondary" onPress={close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1 },
  panel: { borderWidth: 1, borderRadius: 14, padding: 12 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cells: { flexDirection: 'row', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  play: { width: '31.5%', minHeight: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center', padding: 6 },
  pitch: { flex: 1, height: 72, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  posChip: { minWidth: 54, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm, borderWidth: Line },
});

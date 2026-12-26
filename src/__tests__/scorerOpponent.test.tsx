import '../../jest/dom';
import { act, type ReactElement } from 'react';
// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡實際點按畫面
import { createRoot } from 'react-dom/client';

import { BoxScore } from '@/components/scoring/box-score';
import { Scorer } from '@/components/scoring/scorer';
import { clubRules, slotPlayers, type GameContext } from '@/lib/scoring/data';
import { replay, type GameEvent, type LineupInput } from '@/lib/scoring/engine';
import { slotFielderId, slotLineup } from '@/lib/scoring/slots';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: unknown }) => children }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null, setItem: async () => undefined }));
// 伺服器連不上：事件留在手機上，畫面照常運作
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: async () => ({ data: null, error: { message: 'offline' } }) } }));
jest.mock('expo-router', () => ({}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@/theme/ThemeProvider', () => ({ useThemeSchemeOrNull: () => 'light' }));
jest.mock('@/i18n/v2', () => ({
  useI18n: () => ({ lang: 'zh-Hant', t: (k: string, p?: Record<string, string | number>) => jest.requireActual('@/i18n/lookup').lookup('zh-Hant', k, p) }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const names = { batter: (n: number) => `第 ${n} 棒`, pitcher: (n: number) => `投手 ${n}` };
const our: LineupInput = { order: POS.map((_, i) => `a${i + 1}`), bench: ['a10'], def: Object.fromEntries(POS.map((p, i) => [`a${i + 1}`, p])), pitcher: null };
const people = [...our.order, 'a10'].map((id) => ({ id, name: `我方${id}`, number: null, positions: [] }));
const oldOrder = POS.map((_, i) => `slot:1:${i + 1}`);
const oldLineup: LineupInput = { order: oldOrder, bench: [], def: Object.fromEntries(oldOrder.map((id, i) => [id, POS[i]])), pitcher: null };

function context(opponent: LineupInput, events: GameEvent[] = []): GameContext {
  const rosters: GameContext['rosters'] = [people, slotPlayers(1, 9, names)];
  return {
    game: { id: 'g', away: { name: '我隊' }, home: { name: '對手隊' }, away_team_id: 'A', home_team_id: 'H' },
    record: { id: 'r', locked_at: 'x' }, ourTeamId: 'A', rules: clubRules(7), innings: 7, rosters,
    players: Object.fromEntries(rosters.flat().map((p) => [p.id, p])),
    lineups: [our, opponent], events: events.map((ev, i) => ({ seq: i + 1, ev })), going: [],
  } as unknown as GameContext;
}

let root: { render: (e: ReactElement) => void; unmount: () => void };
async function show(el: ReactElement) {
  const host = document.body.appendChild(document.createElement('div'));
  await act(async () => {
    root = createRoot(host);
    root.render(el);
  });
}
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

const buttons = () => [...document.querySelectorAll<HTMLElement>('[role="button"],button')];
const button = (label: string) => buttons().find((b) => b.textContent === label || b.getAttribute('aria-label') === label);
const labels = () => buttons().map((b) => b.textContent);
const text = () => document.body.textContent ?? '';
async function tap(label: string) {
  const b = button(label);
  if (!b) throw new Error(`找不到按鈕「${label}」：${labels().join('|')}`);
  await act(async () => b.click());
}
const out: GameEvent = { t: 'play', k: 'go', batter: 0, runners: [] };

test('對手守備時只有對手換投，沒有守備調度；我方打擊仍有代打代跑', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9))} onDone={() => {}} />);
  expect(labels()).toEqual(expect.arrayContaining(['對手換投', '代打', '代跑']));
  expect(labels()).not.toContain('守備調度');
  expect(labels()).not.toContain('換投');
});

test('對手打擊時沒有代打代跑；我方仍有換投和守備調度', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9), [out, out, out])} onDone={() => {}} />);
  expect(text()).toContain('第 1 棒');
  expect(labels()).toEqual(expect.arrayContaining(['換投', '守備調度']));
  for (const l of ['代打', '代跑', '對手換投']) expect(labels()).not.toContain(l);
});

test('對手換投列出四位，選投手 3 就換，上一步換回投手 1', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9))} onDone={() => {}} />);
  await tap('對手換投');
  expect(labels()).toEqual(expect.arrayContaining(['投手 1', '投手 2', '投手 3', '投手 4']));
  await tap('投手 3');
  expect(text()).toContain('換投：投手 1 → 投手 3');
  await tap('↶ 上一步');
  expect(text()).not.toContain('投手 3');
  expect(text()).toContain('投手 1');
});

test('選到目前的投手不會多記一筆換投', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9))} onDone={() => {}} />);
  await tap('對手換投');
  await tap('投手 1');
  expect(text()).not.toContain('換投：');
});

test('對手失誤只選守位', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9))} onDone={() => {}} />);
  await tap('失誤上壘');
  expect(labels()).toEqual(expect.arrayContaining(['投手', '捕手', '一壘手', '二壘手', '三壘手', '游擊手', '左外野手', '中外野手', '右外野手', '不指定']));
  expect(labels().some((l) => l?.includes('棒'))).toBe(false);
});

test('我方失誤仍列出我方球員', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9), [out, out, out])} onDone={() => {}} />);
  await tap('失誤上壘');
  expect(labels()).toContain('SS 我方a6');
  expect(labels()).not.toContain('游擊手');
});

test('改版前開始的比賽維持原本的按鈕', async () => {
  await show(<Scorer ctx={context(oldLineup)} onDone={() => {}} />);
  expect(labels()).toEqual(expect.arrayContaining(['換投', '守備調度']));
  expect(labels()).not.toContain('對手換投');
});

test('攻守紀錄表：對手打者守位顯示 –，列出上場投手與失誤守位', async () => {
  const err = (fielder: string | null): GameEvent => ({ t: 'play', k: 'err', batter: 1, runners: [], fielder });
  const ctx = context(slotLineup(1, 9), [err(slotFielderId(1, 'SS')), err(null), { t: 'sub', kind: 'pit', side: 1, pid: 'slot:1:P2' }, out]);
  await show(<BoxScore ctx={ctx} state={replay(ctx.lineups!, 7, ctx.events)} />);
  expect(text()).toContain('1. 第 1 棒–');
  expect(text()).toContain('投手 1');
  expect(text()).toContain('投手 2');
  expect(text()).not.toContain('投手 3');
  expect(text()).toContain('失誤：游擊手 1');
  expect(text()).toContain('另有 1 次失誤');
});

test('打者成績寫安打、得分；投手成績寫被安、失分', async () => {
  await show(<Scorer ctx={context(slotLineup(1, 9))} onDone={() => {}} />);
  expect(text()).toContain('0打數0安打0打點0得分0保送0三振');
  expect(text()).toContain('0投球數0.0局數0被安0三振0保送0失分');
});

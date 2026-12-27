import type { Player } from '@/data/types';
import { playerList } from '@/lib/player-list';

const p = (id: string, jerseyNumber: string | null, firstName: string, lastName = '', teamIds = ['t1']): Player => ({
  id, teamId: teamIds[0] ?? null, teamIds, firstName, lastName, jerseyNumber, position: null, bats: null, throws: null, userId: null,
});
const players = [p('ten', '10', 'Ken', 'Mori'), p('none', null, 'Ann', 'Lee'), p('nine', '9', '子謙', '林'), p('teamless', '1', 'Bo', '', [])];
const ids = (q: string) => playerList(players, q).map((x) => x.id);

test('orders by jersey as a number, players without one last, and leaves out players without a team', () => {
  expect(ids('')).toEqual(['nine', 'ten', 'none']);
});

test.each([
  ['10', ['ten']],
  ['#9', ['nine']],
  ['ken', ['ten']],
  ['MORI', ['ten']],
  ['ken mori', ['ten']],
  ['林子謙', ['nine']],
  ['子謙 林', ['nine']],
  ['  ', ['nine', 'ten', 'none']],
  ['zzz', []],
])('search %s', (q, expected) => {
  expect(ids(q)).toEqual(expected);
});

test('does not change the list it was given', () => {
  const before = players.map((x) => x.id);
  playerList(players, '');
  expect(players.map((x) => x.id)).toEqual(before);
});

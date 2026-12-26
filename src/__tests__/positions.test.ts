import { joinPositions, limitPositions, parsePositions, positionOptions, positionsLabel } from '@/lib/positions';
import { prefill } from '@/components/scoring/lineup-setup';

jest.mock('expo-router', () => ({ router: {} }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));

describe('positions', () => {
  it('reads one or several positions, main position first', () => {
    expect(parsePositions('P,SS')).toEqual(['P', 'SS']);
    expect(parsePositions('C')).toEqual(['C']);
    expect(parsePositions(null)).toEqual([]);
  });

  it('stores nothing when no position is picked', () => {
    expect(joinPositions(['P', 'SS'])).toBe('P,SS');
    expect(joinPositions([])).toBeNull();
  });

  it('ignores a fifth position but still lets me remove one', () => {
    const four = ['P', 'SS', 'CF', 'C'];
    expect(limitPositions(four, [...four, '1B'])).toEqual(four);
    expect(limitPositions(four, ['SS', 'CF', 'C'])).toEqual(['SS', 'CF', 'C']);
  });

  it('labels every position', () => {
    expect(positionsLabel('P,UT', (p) => (p === 'UT' ? '工具人' : p))).toBe('P / 工具人');
    expect(positionsLabel(null, (p) => p)).toBeNull();
  });

  it('offers a saved position that is not in the usual list, so it can be removed', () => {
    expect(positionOptions('DH')).toContain('DH');
    expect(positionOptions('P')).not.toContain('DH');
  });
});

describe('lineup prefill', () => {
  const p = (id: string, positions: string[]) => ({ id, name: id, number: null, positions });
  it('falls back to the next position when the main one is taken', () => {
    expect(prefill([p('a', ['SS']), p('b', ['SS', '2B']), p('c', ['SS'])], [], 9).def).toEqual({ a: 'SS', b: '2B' });
  });
});

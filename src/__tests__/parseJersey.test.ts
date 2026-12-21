import { parseJersey } from '@/lib/members';

describe('parseJersey', () => {
  it('empty text means no number', () => {
    expect(parseJersey('')).toEqual({ ok: true, value: null });
    expect(parseJersey('  ')).toEqual({ ok: true, value: null });
  });
  it('accepts 0 to 99', () => {
    expect(parseJersey('0')).toEqual({ ok: true, value: 0 });
    expect(parseJersey(' 42 ')).toEqual({ ok: true, value: 42 });
    expect(parseJersey('99')).toEqual({ ok: true, value: 99 });
  });
  it('rejects anything else', () => {
    expect(parseJersey('100').ok).toBe(false);
    expect(parseJersey('-1').ok).toBe(false);
    expect(parseJersey('1.5').ok).toBe(false);
    expect(parseJersey('ab').ok).toBe(false);
  });
});

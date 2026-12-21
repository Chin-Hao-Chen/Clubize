import type { ClubEvent } from '@/data/types';
import { dayMarks, monthRange } from '@/lib/schedule';

const ev = (id: string, kind: ClubEvent['kind'], startsAt: string, cancelled = false): ClubEvent => ({
  id, clubId: 'c1', teamIds: ['t1'], kind, title: id, startsAt, endsAt: null,
  meetAt: null, meetPoint: null, venue: null, gameId: null, cancelled,
});

describe('dayMarks', () => {
  it('marks days in Taipei time, games over other events, skipping cancelled ones', () => {
    const marks = dayMarks([
      ev('a', 'practice', '2026-12-22T17:00:00Z'), // 12/23 01:00 台灣
      ev('b', 'game', '2026-12-23T02:00:00Z'),
      ev('c', 'practice', '2026-12-24T02:00:00Z', true),
      ev('d', 'other', '2026-12-25T02:00:00Z'),
    ]);
    expect([...marks.entries()]).toEqual([
      ['2026-12-23', 'game'],
      ['2026-12-25', 'event'],
    ]);
  });
});

describe('monthRange', () => {
  it('covers a whole month in Taipei time', () => {
    expect(monthRange(2026, 11)).toEqual({ from: '2026-11-30T16:00:00.000Z', to: '2026-12-31T16:00:00.000Z' });
  });
});

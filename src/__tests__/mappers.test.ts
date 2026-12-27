import { attendingIds, rsvpToStatus, statusToRsvp, summarize, toClubEvent, toPost } from '@/data/mappers';
import type { Announcement } from '@/lib/announcements';
import type { EventRow } from '@/lib/events';

const row = (over: Partial<EventRow> = {}): EventRow => ({
  id: 'e1',
  club_id: 'c1',
  kind: 'practice',
  title: 'U12 練習',
  starts_at: '2026-12-23T16:30:00Z',
  ends_at: '2026-12-23T18:00:00Z',
  cancelled_at: null,
  notes: null,
  series_id: null,
  roll_taken_at: null,
  venue: { id: 'v1', name: 'Vidy' },
  event_teams: [
    { team_id: 't12', teams: { name: 'U12' } },
    { team_id: 't15', teams: { name: 'U15' } },
  ],
  game_id: null,
  game: null,
  meet_at: '2026-12-23T16:15:00Z',
  meet_point: '一壘側',
  ...over,
});

describe('toClubEvent', () => {
  it('keeps every team of a multi-team event', () => {
    expect(toClubEvent(row()).teamIds).toEqual(['t12', 't15']);
  });
  it('marks cancelled events', () => {
    expect(toClubEvent(row()).cancelled).toBe(false);
    expect(toClubEvent(row({ cancelled_at: '2026-12-20T10:00:00Z' })).cancelled).toBe(true);
  });
  it('keeps the event notes', () => {
    expect(toClubEvent(row({ notes: '記得帶手套' })).notes).toBe('記得帶手套');
    expect(toClubEvent(row({ notes: null })).notes).toBeNull();
  });
  it('maps venue and meeting details', () => {
    const e = toClubEvent(row());
    expect(e.venue).toEqual({ id: 'v1', name: 'Vidy' });
    expect(e.meetAt).toBe('2026-12-23T16:15:00Z');
    expect(e.meetPoint).toBe('一壘側');
    expect(e.kind).toBe('practice');
  });
});

describe('rsvp mapping', () => {
  it('maps database replies to app statuses', () => {
    expect(rsvpToStatus('yes')).toBe('going');
    expect(rsvpToStatus('no')).toBe('absent');
    expect(rsvpToStatus('maybe')).toBe('maybe');
    expect(rsvpToStatus(null)).toBeNull();
  });
  it('maps app statuses back', () => {
    expect(statusToRsvp('going')).toBe('yes');
    expect(statusToRsvp('absent')).toBe('no');
    expect(statusToRsvp('maybe')).toBe('maybe');
  });
});

describe('summarize', () => {
  it('counts replies of the roster only', () => {
    const a = (playerId: string, status: 'going' | 'absent' | 'maybe' | null) => ({ eventId: 'e1', playerId, status, reason: null, checkedIn: false });
    const rows = [a('p1', 'going'), a('p2', 'going'), a('p3', 'absent'), a('x9', 'going')];
    expect(summarize(rows, ['p1', 'p2', 'p3', 'p4', 'p5'])).toEqual({ going: 2, absent: 1, maybe: 0, noReply: 2, total: 5 });
  });
});

describe('attendingIds', () => {
  const a = (playerId: string, status: 'going' | 'absent' | 'maybe' | null, checkedIn = false) => ({ eventId: 'e1', playerId, status, reason: null, checkedIn });
  const rows = [a('p1', 'absent'), a('going', 'going'), a('no', 'absent'), a('maybe', 'maybe'), a('came', 'absent', true)];

  it('adds others who said they are coming, or were checked in, to a practice', () => {
    expect(attendingIds('practice', ['p1', 'p2'], rows)).toEqual(['p1', 'p2', 'going', 'came']);
  });
  it('is the team roster only for a game', () => {
    expect(attendingIds('game', ['p1', 'p2'], rows)).toEqual(['p1', 'p2']);
  });
});

describe('toPost', () => {
  it('maps teams and club-wide posts', () => {
    const base: Announcement = {
      id: 'a1',
      club_id: 'c1',
      author_id: 'u1',
      title: '冬季練習',
      body: '內容',
      pinned: true,
      image_path: null,
      needs_ack: true,
      created_at: '2026-12-20T10:00:00Z',
      updated_at: '2026-12-20T10:00:00Z',
      announcement_teams: [],
    };
    expect(toPost(base, null)).toMatchObject({ id: 'a1', teamIds: [], pinned: true, imageUrl: null, createdAt: '2026-12-20T10:00:00Z' });
    expect(toPost({ ...base, announcement_teams: [{ team_id: 't12', teams: { name: 'U12' } }] }, 'https://x/img').teamIds).toEqual(['t12']);
  });
});

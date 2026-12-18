import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

import { DemoRepository } from '@/data/demoRepository';
import { resolveAccess, type ClubAccess } from '@/data/DataProvider';
import type { ClubRepository } from '@/data/repository';
import { withLocalized } from '@/i18n';
import { ageOn, clubParts, clubWallTimeToIso, parseSwissDate, parseTime, toSwissDate } from '@/lib/dates';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

describe('Swiss date and time input', () => {
  it('reads dates written the Swiss way', () => {
    expect(parseSwissDate('20.12.2026')).toBe('2026-12-20');
    expect(parseSwissDate('1.3.27')).toBe('2027-03-01');
    expect(parseSwissDate('29.02.2027')).toBeNull();
    expect(parseSwissDate('2026-12-20')).toBeNull();
    expect(toSwissDate('2026-03-01')).toBe('01.03.2026');
  });

  it('reads 24-hour times', () => {
    expect(parseTime('9:30')).toBe('09:30');
    expect(parseTime('18.15')).toBe('18:15');
    expect(parseTime('1830')).toBe('18:30');
    expect(parseTime('18')).toBe('18:00');
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('6pm')).toBeNull();
  });

  it('round-trips club time across daylight saving', () => {
    for (const [date, time] of [['2026-03-29', '10:00'], ['2026-10-25', '02:30'], ['2026-12-20', '18:45']]) {
      const parts = clubParts(clubWallTimeToIso(date, time));
      expect(parts.date).toBe(date);
      if (time !== '02:30') expect(parts.time).toBe(time);
    }
  });

  it('computes age on a day', () => {
    expect(ageOn('2012-12-14', '2026-12-13')).toBe(13);
    expect(ageOn('2012-12-13', '2026-12-13')).toBe(14);
  });
});

describe('withLocalized', () => {
  it('fills English on a new value', () => {
    expect(withLocalized(null, 'de', 'Training')).toEqual({ en: 'Training', de: 'Training' });
    expect(withLocalized(null, 'en', 'Practice')).toEqual({ en: 'Practice' });
  });
  it('keeps a real English translation when editing another language', () => {
    expect(withLocalized({ en: 'Practice', de: 'Training' }, 'de', 'Schlagtraining')).toEqual({ en: 'Practice', de: 'Schlagtraining' });
  });
  it('keeps the English original when the first translation is added', () => {
    expect(withLocalized({ en: 'Practice' }, 'de', 'Training')).toEqual({ en: 'Practice', de: 'Training' });
  });
  it('adds no copy when the English text was left as it was', () => {
    expect(withLocalized({ en: 'Practice' }, 'de', 'Practice')).toEqual({ en: 'Practice' });
  });
  it('updates English when it was a copy', () => {
    expect(withLocalized({ en: 'Training', de: 'Training' }, 'de', 'Schlagtraining')).toEqual({ en: 'Schlagtraining', de: 'Schlagtraining' });
  });
});

describe('resolveAccess', () => {
  const row = (clubId: string, access: ClubAccess['access']): ClubAccess => ({
    clubId, clubName: clubId, access, requestId: null, requestRole: null, requestTeam: null, decisionNote: null,
  });
  const make = (clubId: string) => ({ clubId }) as ClubRepository;

  it('opens the member club first', () => {
    const s = resolveAccess([row('a', 'fan'), row('b', 'member')], {}, make);
    expect(s.status === 'ready' && s.repo.clubId).toBe('b');
  });
  it('shows the waiting screen for a pending request', () => {
    expect(resolveAccess([row('a', 'pending'), row('b', 'none')], {}, make).status).toBe('pending');
  });
  it('lets fans in', () => {
    expect(resolveAccess([row('a', 'fan')], {}, make).status).toBe('ready');
  });
  it('asks everyone else to join, keeping a rejection', () => {
    const s = resolveAccess([row('a', 'rejected')], {}, make);
    expect(s.status).toBe('join');
    expect(s.status === 'join' && s.rejected?.clubId).toBe('a');
  });
});

describe('DemoRepository editing', () => {
  const U12 = '00000000-0000-4000-8001-000000000001';
  const U18 = '00000000-0000-4000-8001-000000000002';
  const input = (teamId: string | null) => ({
    teamId, type: 'practice' as const, visibility: 'team' as const, title: { en: 'Extra practice' },
    startsAt: clubWallTimeToIso('2026-12-20', '10:00'), endsAt: null, meetAt: null, meetPoint: null,
    locationName: null, locationAddress: null, kit: null, opponent: null, isHome: null,
  });

  it('lets the U12 coach add, cancel and delete a U12 event', async () => {
    const repo = new DemoRepository();
    const id = await repo.createEvent(input(U12));
    expect((await repo.getEvent(id)).title.en).toBe('Extra practice');
    await repo.setEventStatus(id, 'cancelled');
    expect((await repo.getEvent(id)).status).toBe('cancelled');
    await repo.deleteEvent(id);
    await expect(repo.getEvent(id)).rejects.toThrow();
  });

  it('refuses other teams and club-wide events for a coach', async () => {
    const repo = new DemoRepository();
    await expect(repo.createEvent(input(U18))).rejects.toThrow('not allowed');
    await expect(repo.createEvent(input(null))).rejects.toThrow('not allowed');
  });

  it('approves a parent by adding the child to the team', async () => {
    const repo = new DemoRepository();
    const [first] = await repo.listJoinRequests();
    const before = (await repo.listPlayers(U12)).length;
    await repo.approveJoin(first.id, {});
    expect((await repo.listPlayers(U12)).length).toBe(before + 1);
    expect((await repo.listJoinRequests()).find((r) => r.id === first.id)).toBeUndefined();
  });
});

describe('DemoRepository photos', () => {
  it('keeps a post photo and shows it', async () => {
    const repo = new DemoRepository();
    const { path, url } = await repo.uploadPostImage('file:///tmp/photo.jpg');
    const id = await repo.createPost({
      teamId: '00000000-0000-4000-8001-000000000001', kind: 'report', visibility: 'public',
      title: { en: 'Photo report' }, summary: null, body: { en: 'x' }, pinned: false, requiresAck: false,
      imagePath: path, imageConsent: true,
    });
    expect((await repo.getPost(id)).imageUrl).toBe(url);
  });
});

describe('DemoRepository profile photos', () => {
  const LUCA = '00000000-0000-4000-8002-000000000001';
  it('waits for the parent, then shows the photo', async () => {
    const repo = new DemoRepository();
    await repo.setPlayerPhoto(LUCA, 'file:///luca.jpg');
    expect((await repo.getPlayer(LUCA)).photoStatus).toBe('pending');
    await repo.decidePlayerPhoto(LUCA, true);
    expect((await repo.getPlayer(LUCA)).photoStatus).toBe('approved');
  });
  it('deletes a declined photo', async () => {
    const repo = new DemoRepository();
    await repo.setPlayerPhoto(LUCA, 'file:///luca.jpg');
    await repo.decidePlayerPhoto(LUCA, false);
    const p = await repo.getPlayer(LUCA);
    expect([p.photoPath, p.photoStatus]).toEqual([null, 'declined']);
  });
});

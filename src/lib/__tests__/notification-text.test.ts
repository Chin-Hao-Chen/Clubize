import { lookup } from '@/i18n/lookup';
import { badgeText, describeNotification, relativeTime, type AppNotification } from '@/lib/notification-text';

const zh = (k: string, p?: Record<string, string | number>) => lookup('zh-Hant', k, p);
const en = (k: string, p?: Record<string, string | number>) => lookup('en', k, p);
const base: AppNotification = { id: 'n1', club_id: 'c', kind: 'announcement', ref_id: 'r1', data: {}, created_at: '2026-12-20T10:00:00Z', read_at: null };

describe('describeNotification', () => {
  it('new announcement shows its title and opens that announcement', () => {
    const d = describeNotification({ ...base, data: { title: '週六停練' } }, zh, 'zh-TW');
    expect(d.title).toBe('新公告');
    expect(d.body).toBe('週六停練');
    expect(d.icon).toBe('megaphone-outline');
    expect(d.href).toBe('/news/r1');
    expect(describeNotification({ ...base, ref_id: null }, zh, 'zh-TW').href).toBe('/news');
  });
  it('new event asks to reply and opens the event', () => {
    const d = describeNotification({ ...base, kind: 'event_new', data: { title: 'Practice', kind: 'practice', starts_at: '2026-12-21T17:00:00Z' } }, en, 'en');
    expect(d.title).toBe('New event: please reply');
    expect(d.body).toContain('Practice');
    expect(d.href).toBe('/event/r1');
  });
  it('changed and cancelled events open the event', () => {
    expect(describeNotification({ ...base, kind: 'event_changed', data: { title: 'P', starts_at: base.created_at } }, zh, 'zh-TW').title).toBe('活動有異動');
    expect(describeNotification({ ...base, kind: 'event_cancelled', data: { title: 'P', starts_at: base.created_at } }, zh, 'zh-TW').title).toBe('活動已取消');
  });
  it('finished game shows the score and opens the games tab (game pages come with scoring)', () => {
    const d = describeNotification({ ...base, kind: 'game_final', data: { home: 'Eagles', away: 'Lions', home_score: 3, away_score: 2 } }, en, 'en');
    expect(d.body).toBe('Eagles 3 : 2 Lions');
    expect(d.href).toBe('/games');
  });
  it('new member names the person and opens the teams tab', () => {
    const d = describeNotification({ ...base, kind: 'member_joined', ref_id: 'u', data: { name: '小明', role: 'parent' } }, zh, 'zh-TW');
    expect(d.body).toBe('小明（成員）加入了俱樂部');
    expect(d.href).toBe('/teams');
  });
});

describe('badgeText', () => {
  it('hides zero and caps at 99+', () => {
    expect(badgeText(0)).toBe('');
    expect(badgeText(7)).toBe('7');
    expect(badgeText(120)).toBe('99+');
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  it('uses minutes, hours and days', () => {
    expect(relativeTime('2026-12-20T11:59:40Z', now, zh, 'zh-TW')).toBe('剛剛');
    expect(relativeTime('2026-12-20T11:15:00Z', now, zh, 'zh-TW')).toBe('45 分鐘前');
    expect(relativeTime('2026-12-20T09:00:00Z', now, zh, 'zh-TW')).toBe('3 小時前');
    expect(relativeTime('2026-12-18T12:00:00Z', now, zh, 'zh-TW')).toBe('2 天前');
  });
  it('shows a date after a week', () => {
    expect(relativeTime('2026-12-01T12:00:00Z', now, en, 'en')).not.toMatch(/ago/);
  });
});

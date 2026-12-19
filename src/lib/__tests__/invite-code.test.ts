import { inviteStatus, joinUrl, normalizeCode, parseJoinPayload } from '@/lib/invite-code';

test('normalizeCode', () => {
  expect(normalizeCode('ab3 k-9x')).toBe('AB3K9X');
  expect(normalizeCode('AB3K9')).toBeNull();
  expect(normalizeCode('AB3K90')).toBeNull(); // 0 不在字元集
  expect(normalizeCode('AB3K9XY')).toBeNull();
});

test('joinUrl', () => {
  expect(joinUrl('AB3K9X')).toBe('clubize://join?code=AB3K9X');
});

test('parseJoinPayload', () => {
  expect(parseJoinPayload('clubize://join?code=ab3k9x')).toBe('AB3K9X');
  expect(parseJoinPayload('exp://192.168.1.2:8081/--/join?code=AB3K9X')).toBe('AB3K9X');
  expect(parseJoinPayload(' ab3k9x ')).toBe('AB3K9X');
  expect(parseJoinPayload('https://example.com')).toBeNull();
  expect(parseJoinPayload('clubize://join?code=BAD')).toBeNull();
});

test('inviteStatus', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  expect(inviteStatus({ expires_at: '2026-12-26T12:00:00Z', revoked_at: null }, now)).toBe('active');
  expect(inviteStatus({ expires_at: '2026-12-18T12:00:00Z', revoked_at: null }, now)).toBe('expired');
  expect(inviteStatus({ expires_at: '2026-12-26T12:00:00Z', revoked_at: '2026-12-19T10:00:00Z' }, now)).toBe('revoked');
});

import { clubDescriptionInput, CLUB_DESCRIPTION_MAX } from '@/lib/club-description';

describe('clubDescriptionInput', () => {
  it('trims and keeps line breaks inside', () => {
    expect(clubDescriptionInput('  成立於 2010 年\n歡迎加入  ')).toEqual({ ok: true, value: '成立於 2010 年\n歡迎加入' });
  });
  it('blank clears the description', () => {
    expect(clubDescriptionInput('   ')).toEqual({ ok: true, value: null });
  });
  it('allows 500 characters and refuses more', () => {
    expect(CLUB_DESCRIPTION_MAX).toBe(500);
    expect(clubDescriptionInput('字'.repeat(500)).ok).toBe(true);
    expect(clubDescriptionInput('字'.repeat(501))).toEqual({ ok: false });
  });
});

import { logoInitial } from '@/lib/club-logo-initial';

describe('logoInitial', () => {
  it('取中文名稱第一個字', () => expect(logoInitial('台北老鷹')).toBe('台'));
  it('略過前面的空白並把英文轉大寫', () => expect(logoInitial('  bears')).toBe('B'));
  it('emoji 不會被切成半個字', () => expect(logoInitial('⚾️ Club')).toBe('⚾'));
  it('空白名稱顯示問號', () => expect(logoInitial('  ')).toBe('?'));
});

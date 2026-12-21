import { logoInitial, logoSaveFormat } from '@/lib/club-logo-initial';

describe('logoInitial', () => {
  it('取中文名稱第一個字', () => expect(logoInitial('台北老鷹')).toBe('台'));
  it('略過前面的空白並把英文轉大寫', () => expect(logoInitial('  bears')).toBe('B'));
  it('emoji 不會被切成半個字', () => expect(logoInitial('⚾️ Club')).toBe('⚾'));
  it('空白名稱顯示問號', () => expect(logoInitial('  ')).toBe('?'));
});

describe('logoSaveFormat', () => {
  it('PNG 保持 PNG（保留透明背景）', () => expect(logoSaveFormat('image/png', 'file:///a/logo.png')).toBe('png'));
  it('沒有 mimeType 時看副檔名', () => expect(logoSaveFormat(undefined, 'file:///a/LOGO.PNG')).toBe('png'));
  it('照片轉 JPEG', () => expect(logoSaveFormat('image/jpeg', 'file:///a/b.jpg')).toBe('jpeg'));
  it('HEIC 等其他格式也轉 JPEG', () => expect(logoSaveFormat('image/heic', 'file:///a/b.heic')).toBe('jpeg'));
});

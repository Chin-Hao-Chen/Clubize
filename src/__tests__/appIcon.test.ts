import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import app from '../../app.json';

const root = join(__dirname, '../..');
// PNG 檔頭：寬、高、色彩類型（4 與 6 代表有透明色版）
const png = (path: string) => {
  const b = readFileSync(join(root, path));
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: [4, 6].includes(b[25]) };
};

describe('app icon', () => {
  const { icon, ios, android } = app.expo;

  it('is a 1024 square without transparency, as the App Store requires', () => {
    expect(png(icon)).toEqual({ width: 1024, height: 1024, alpha: false });
  });

  it('uses the Clubize icon on iPhone, not the Expo template', () => {
    expect(ios).not.toHaveProperty('icon');
    expect(existsSync(join(root, 'assets/expo.icon'))).toBe(false);
  });

  it('has transparent Android layers of one size', () => {
    const { foregroundImage, monochromeImage } = android.adaptiveIcon;
    for (const p of [foregroundImage, monochromeImage]) expect(png(p)).toEqual({ width: 1024, height: 1024, alpha: true });
  });
});

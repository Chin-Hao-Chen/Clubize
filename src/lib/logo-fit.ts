/** logo 對角線占圓形直徑的比例，留一點白邊。 */
const FILL = 0.96;

/** 依 logo 的寬高比，算出能完整放進圓形的最大尺寸（四個角都在圓內）。比例不明時當成正方形。 */
export function fitInCircle(ratio: number, diameter: number): { width: number; height: number } {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const height = (diameter * FILL) / Math.hypot(r, 1);
  return { width: height * r, height };
}

/** 圓形比原本的版面高時，用負的上下邊距抵銷多出的高度，卡片和清單列就不會變高。 */
export function overflowMargin(size: number, rowSize: number): number {
  return size > rowSize ? (rowSize - size) / 2 : 0;
}

/** 頂欄右邊的通知鈴鐺（含邊距）占的寬度。 */
const BELL = 64;

/** 首頁頂欄標題的最大寬度：左右各留一個鈴鐺的位置，長名稱才不會把鈴鐺擠出畫面，也能保持置中。 */
export function headerTitleWidth(screenWidth: number): number {
  return screenWidth - 2 * BELL;
}

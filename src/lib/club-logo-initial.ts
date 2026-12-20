// 沒有 logo 時顯示的字：名稱第一個字（以字元計，不會把 emoji 切半），英文轉大寫
export function logoInitial(name: string): string {
  const first = [...name.trim()][0];
  return first ? first.toUpperCase() : '?';
}

// 沒有 logo 時顯示的字：名稱第一個字（以字元計，不會把 emoji 切半），英文轉大寫
export function logoInitial(name: string): string {
  const first = [...name.trim()][0];
  return first ? first.toUpperCase() : '?';
}

// 存檔格式：PNG 保持 PNG（logo 常有透明背景），其他照片一律轉 JPEG
export function logoSaveFormat(mimeType: string | null | undefined, uri: string): 'png' | 'jpeg' {
  if (mimeType) return mimeType === 'image/png' ? 'png' : 'jpeg';
  return /\.png$/i.test(uri) ? 'png' : 'jpeg';
}

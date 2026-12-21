import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { logoSaveFormat } from '@/lib/club-logo-initial';
import { supabase } from '@/lib/supabase';

const BUCKET = 'club-logos';
const SIZE = 512;

// 公開空間的 logo 直接用公開網址；路徑每次上傳都不同，換圖後不會看到快取的舊圖
export function clubLogoUrl(path: string | null | undefined): string | null {
  return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null;
}

export type PickedLogo = { uri: string; format: 'png' | 'jpeg' };

// 從相簿選一張圖，不裁切、保留原本比例，最長邊縮到 512 像素；PNG 保持透明，其他轉 JPEG。取消時回傳 null
export async function pickClubLogo(): Promise<PickedLogo | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
  if (res.canceled || !res.assets[0]) return null;
  const asset = res.assets[0];
  const format = logoSaveFormat(asset.mimeType, asset.uri);
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > SIZE) ctx.resize(asset.width >= asset.height ? { width: SIZE } : { height: SIZE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync(format === 'png' ? { format: SaveFormat.PNG } : { format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: saved.uri, format };
}

// 上傳新 logo、寫入俱樂部，再刪掉舊檔；失敗時不留下沒用到的新檔
export async function setClubLogo(clubId: string, logo: PickedLogo | null, oldPath: string | null | undefined): Promise<void> {
  let path: string | null = null;
  if (logo) {
    const body = await (await fetch(logo.uri)).arrayBuffer();
    const ext = logo.format === 'png' ? 'png' : 'jpg';
    path = `${clubId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: `image/${logo.format}` });
    if (error) throw new Error(error.message);
  }
  const { data, error } = await supabase.from('clubs').update({ logo_path: path }).eq('id', clubId).select('id');
  if (error || !data?.length) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(error?.message ?? 'not admin');
  }
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
}

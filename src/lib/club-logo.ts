import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

const BUCKET = 'club-logos';
const SIZE = 512;

// 公開空間的 logo 直接用公開網址；路徑每次上傳都不同，換圖後不會看到快取的舊圖
export function clubLogoUrl(path: string | null | undefined): string | null {
  return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null;
}

// 從相簿選一張圖並裁成正方形，縮到 512 像素壓成 JPEG；取消時回傳 null
export async function pickClubLogo(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (res.canceled || !res.assets[0]) return null;
  const asset = res.assets[0];
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width > SIZE) ctx.resize({ width: SIZE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}

// 上傳新 logo、寫入俱樂部，再刪掉舊檔；失敗時不留下沒用到的新檔
export async function setClubLogo(clubId: string, uri: string | null, oldPath: string | null | undefined): Promise<void> {
  let path: string | null = null;
  if (uri) {
    const body = await (await fetch(uri)).arrayBuffer();
    path = `${clubId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw new Error(error.message);
  }
  const { data, error } = await supabase.from('clubs').update({ logo_path: path }).eq('id', clubId).select('id');
  if (error || !data?.length) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(error?.message ?? 'not admin');
  }
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
}

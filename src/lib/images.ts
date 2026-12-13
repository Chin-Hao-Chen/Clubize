import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Longest side of uploaded photos: sharp on phones, small enough for mobile data. */
const MAX_SIDE = 1600;

/**
 * Lets the user pick a photo and prepares it for upload: at most 1600 px, JPEG.
 * Works in Expo Go, installed builds and the browser. Returns a local URI, or null if cancelled.
 * Re-encoding also drops the photo's metadata such as GPS position.
 */
export async function pickPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width >= asset.height && asset.width > MAX_SIDE) ctx.resize({ width: MAX_SIDE });
  else if (asset.height > asset.width && asset.height > MAX_SIDE) ctx.resize({ height: MAX_SIDE });
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return out.uri;
}

import { T } from '@/components/ui';

/** 俱樂部簡介；沒填就不顯示。 */
export function ClubAbout({ text }: { text: string | null | undefined }) {
  return text?.trim() ? <T>{text.trim()}</T> : null;
}

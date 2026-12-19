// 邀請碼：6 碼，去掉容易混淆的 0、O、1、I
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
const VALID = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

// 去掉空白與連字號、轉大寫；不是合法邀請碼就回傳 null
export function normalizeCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, '').toUpperCase();
  return VALID.test(code) ? code : null;
}

export function joinUrl(code: string): string {
  return `clubize://join?code=${code}`;
}

// 掃到的 QR code 或貼上的文字：可以是 clubize://join?code=…、Expo Go 開發用的 exp://…/--/join?code=…，或單純的邀請碼
export function parseJoinPayload(text: string): string | null {
  const trimmed = text.trim();
  const m = trimmed.match(/^(?:clubize:\/\/|exp:\/\/[^\s]*?\/--\/)join\?(?:.*&)?code=([^&#\s]+)/i);
  if (m) return normalizeCode(decodeURIComponent(m[1]));
  if (/^[a-z]+:\/\//i.test(trimmed)) return null;
  return normalizeCode(trimmed);
}

export type InviteStatus = 'active' | 'revoked' | 'expired';

export function inviteStatus(inv: { expires_at: string; revoked_at: string | null }, now: Date = new Date()): InviteStatus {
  if (inv.revoked_at) return 'revoked';
  return new Date(inv.expires_at) <= now ? 'expired' : 'active';
}

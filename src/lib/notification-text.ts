import type { Href } from 'expo-router';

import type { IconName } from '@/components/ui';

export type NotificationKind = 'announcement' | 'event_new' | 'event_changed' | 'event_cancelled' | 'game_final' | 'member_joined';

export type AppNotification = {
  id: string;
  club_id: string;
  kind: NotificationKind;
  ref_id: string | null;
  data: Record<string, string | number | null | undefined>;
  created_at: string;
  read_at: string | null;
};

type T = (key: string, params?: Record<string, string | number>) => string;

const ICONS: Record<NotificationKind, IconName> = {
  announcement: 'megaphone-outline',
  event_new: 'help-circle-outline',
  event_changed: 'swap-horizontal-outline',
  event_cancelled: 'close-circle-outline',
  game_final: 'trophy-outline',
  member_joined: 'person-add-outline',
};

function when(iso: unknown, locale: string): string {
  if (typeof iso !== 'string') return '';
  return new Date(iso).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// 通知的圖示、標題、摘要與點下去要去的頁面（文字依使用者語言組成）
export function describeNotification(n: AppNotification, t: T, locale: string): { icon: IconName; title: string; body: string; href: Href | null } {
  const d = n.data ?? {};
  const s = (v: unknown) => (v == null ? '' : String(v));
  const event = () => [s(d.title), when(d.starts_at, locale)].filter(Boolean).join(' · ');
  switch (n.kind) {
    case 'announcement':
      return { icon: ICONS[n.kind], title: t('notify.announcement'), body: s(d.title), href: '/announcements' };
    case 'event_new':
    case 'event_changed':
    case 'event_cancelled':
      return { icon: ICONS[n.kind], title: t(`notify.${n.kind}`), body: event(), href: n.ref_id ? (`/event/${n.ref_id}` as Href) : null };
    case 'game_final':
      return {
        icon: ICONS[n.kind],
        title: t('notify.game_final'),
        body: `${s(d.home)} ${s(d.home_score)} : ${s(d.away_score)} ${s(d.away)}`,
        href: n.ref_id ? (`/game/${n.ref_id}` as Href) : null,
      };
    case 'member_joined':
      return {
        icon: ICONS[n.kind],
        title: t('notify.member_joined'),
        body: t('notify.joinedBody', { name: s(d.name) || '?', role: t(`roles.${s(d.role) === 'admin' || s(d.role) === 'staff' ? s(d.role) : 'member'}`) }),
        href: '/club',
      };
    default:
      return { icon: 'notifications-outline', title: '', body: '', href: null };
  }
}

export function badgeText(n: number): string {
  if (n <= 0) return '';
  return n > 99 ? '99+' : String(n);
}

export function relativeTime(iso: string, now: Date, t: T, locale: string): string {
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (min < 1) return t('notify.justNow');
  if (min < 60) return t('notify.minutesAgo', { n: min });
  if (min < 60 * 24) return t('notify.hoursAgo', { n: Math.floor(min / 60) });
  if (min < 60 * 24 * 7) return t('notify.daysAgo', { n: Math.floor(min / 1440) });
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

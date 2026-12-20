import { rpc } from '@/lib/events';
import type { AppNotification } from '@/lib/notification-text';
import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

// 讀取目前俱樂部最近的通知（只讀得到自己的，資料庫權限保證）
export async function loadNotifications(clubId: string, limit = 100): Promise<AppNotification[]> {
  return must<AppNotification[]>(
    supabase.from('notifications').select('id, club_id, kind, ref_id, data, created_at, read_at').eq('club_id', clubId).order('created_at', { ascending: false }).limit(limit),
  );
}

export async function countUnread(clubId: string): Promise<number> {
  const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('club_id', clubId).is('read_at', null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export function markRead(ids: string[]) {
  return rpc('mark_notifications_read', { p_ids: ids });
}

export function markAllRead(clubId: string) {
  return rpc('mark_all_notifications_read', { p_club_id: clubId });
}

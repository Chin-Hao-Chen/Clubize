import type { MyPlayer } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

export type Announcement = {
  id: string;
  club_id: string;
  author_id: string | null;
  title: string;
  body: string;
  pinned: boolean;
  image_path: string | null;
  needs_ack: boolean;
  created_at: string;
  updated_at: string;
  announcement_teams: { team_id: string; teams: { name: string } | null }[];
};

const SELECT = 'id, club_id, author_id, title, body, pinned, image_path, needs_ack, created_at, updated_at, announcement_teams(team_id, teams(name))';

// 置頂在前，其餘新到舊
export async function loadAnnouncements(clubId: string, limit = 100): Promise<Announcement[]> {
  return must<Announcement[]>(
    supabase.from('announcements').select(SELECT).eq('club_id', clubId).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(limit),
  );
}

export async function loadAnnouncement(id: string): Promise<Announcement> {
  return must<Announcement>(supabase.from('announcements').select(SELECT).eq('id', id).single());
}

// 跟我有關：全俱樂部的公告、我或小孩所在球隊的公告；教練看全部
export function isForMe(a: Announcement, mine: MyPlayer[], coach: boolean): boolean {
  if (coach || !a.announcement_teams.length) return true;
  const teams = new Set(mine.flatMap((p) => p.teamIds));
  return a.announcement_teams.some((x) => teams.has(x.team_id));
}

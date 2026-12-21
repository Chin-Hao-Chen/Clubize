import type { LinkKind } from '@/lib/club-info';
import { sortLinks } from '@/lib/club-info';
import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

// 選單的球場與官方連結讀寫（只有管理員寫得進去，由資料庫權限把關）

export type Venue = { id: string; name: string; address: string | null; notes: string | null };
export type ClubLink = { id: string; kind: LinkKind; label: string | null; url: string; position: number };

export const loadVenues = (clubId: string) =>
  must<Venue[]>(supabase.from('venues').select('id, name, address, notes').eq('club_id', clubId).order('name'));

export const loadVenue = (id: string) => must<Venue>(supabase.from('venues').select('id, name, address, notes').eq('id', id).single());

export async function saveVenue(clubId: string, v: Omit<Venue, 'id'> & { id?: string }): Promise<void> {
  const row = { name: v.name.trim(), address: v.address?.trim() || null, notes: v.notes?.trim() || null };
  if (v.id) await must(supabase.from('venues').update(row).eq('id', v.id).select('id').single());
  else await must(supabase.from('venues').insert({ club_id: clubId, ...row }).select('id').single());
}

export const deleteVenue = (id: string) => must(supabase.from('venues').delete().eq('id', id).select('id').single());

export const loadLinks = async (clubId: string) =>
  sortLinks(await must<ClubLink[]>(supabase.from('club_links').select('id, kind, label, url, position').eq('club_id', clubId)));

export const loadLink = (id: string) => must<ClubLink>(supabase.from('club_links').select('id, kind, label, url, position').eq('id', id).single());

export async function saveLink(clubId: string, l: { id?: string; kind: LinkKind; label: string | null; url: string }): Promise<void> {
  const row = { kind: l.kind, label: l.kind === 'other' ? l.label?.trim() || null : null, url: l.url };
  if (l.id) await must(supabase.from('club_links').update(row).eq('id', l.id).select('id').single());
  else await must(supabase.from('club_links').insert({ club_id: clubId, ...row, position: Math.floor(Date.now() / 1000) }).select('id').single());
}

export const deleteLink = (id: string) => must(supabase.from('club_links').delete().eq('id', id).select('id').single());

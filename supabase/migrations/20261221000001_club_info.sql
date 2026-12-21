-- 首頁選單：球場資訊（加備註）與俱樂部官方連結；俱樂部的這兩樣只有管理員能改

alter table public.venues add column notes text check (char_length(notes) <= 300);

drop policy venues_write on public.venues;
create policy venues_write on public.venues for all to authenticated
  using ((club_id is not null and private.is_admin(club_id)) or (league_id is not null and private.is_organizer(league_id)))
  with check ((club_id is not null and private.is_admin(club_id)) or (league_id is not null and private.is_organizer(league_id)));

create table public.club_links (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('facebook', 'instagram', 'youtube', 'line', 'website', 'other')),
  label text check (char_length(btrim(label)) between 1 and 40),
  url text not null check (url ~ '^https://[^\s/]+\.[^\s]+$' and char_length(url) <= 300),
  position int not null default 0,
  created_at timestamptz not null default now(),
  check (kind <> 'other' or label is not null)
);
create index club_links_club_id_idx on public.club_links (club_id);

alter table public.club_links enable row level security;
create policy club_links_read on public.club_links for select to authenticated using (private.is_member(club_id));
create policy club_links_write on public.club_links for all to authenticated
  using (private.is_admin(club_id)) with check (private.is_admin(club_id));
revoke all on public.club_links from anon;

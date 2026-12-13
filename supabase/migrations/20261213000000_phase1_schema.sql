-- Clubize phase 1 schema: platform → club → team.
--
-- Every club-owned row carries club_id. Composite foreign keys (id, club_id) make it
-- impossible to attach a row to a team, player or event of another club, and row level
-- security (RLS) below makes sure users only see rows of clubs they belong to.
--
-- Localized text columns are jsonb objects like {"en": "...", "fr": "...", "de": "...", "ja": "..."};
-- "en" is required and is the fallback.

-- ─────────────────────────────────────────────────────────────────────────────
-- Types
-- ─────────────────────────────────────────────────────────────────────────────
create type public.club_role as enum ('member', 'club_admin');
create type public.staff_role as enum ('head_coach', 'coach', 'team_admin');
create type public.event_type as enum ('game', 'practice', 'camp', 'event');
create type public.event_status as enum ('scheduled', 'cancelled', 'final');
create type public.rsvp_status as enum ('going', 'absent', 'maybe');
create type public.absence_reason as enum ('sick', 'family', 'school', 'other');
create type public.post_kind as enum ('news', 'notice', 'report', 'tryout');
create type public.visibility as enum ('public', 'members', 'team');
create type public.notification_kind as enum ('rsvp_request', 'notice', 'schedule_change', 'score', 'general');
create type public.invite_role as enum ('member', 'player', 'parent', 'coach');

create function public.is_localized(value jsonb) returns boolean
language sql immutable as $$
  select value is null or (jsonb_typeof(value) = 'object' and value ? 'en')
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  short_name text not null,
  primary_color text not null default '#13294B' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  description jsonb check (public.is_localized(description)),
  founded_year int,
  home_field text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  locale text check (locale in ('en', 'fr', 'de', 'ja')),
  created_at timestamptz not null default now()
);

create table public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.club_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index on public.club_members (user_id);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  abbr text not null,
  name jsonb not null check (public.is_localized(name)),
  age_group text,
  head_coach_name text,
  wins int not null default 0,
  losses int not null default 0,
  sort int not null default 0,
  unique (id, club_id)
);
create index on public.teams (club_id);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  team_id uuid not null,
  -- The player's own account, if they have one (older players). Children are managed by guardians.
  user_id uuid references auth.users (id) on delete set null,
  first_name text not null,
  last_name text not null,
  jersey_number text,
  position text check (position in ('P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'UT')),
  bats text check (bats in ('R', 'L', 'S')),
  throws text check (throws in ('R', 'L')),
  joined_year int,
  -- Only a photo a guardian approved for the public profile goes here.
  public_photo_url text,
  created_at timestamptz not null default now(),
  unique (id, club_id),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade
);
create index on public.players (club_id);
create index on public.players (team_id);
create index on public.players (user_id);

-- Private details of a (often minor) player: visible to guardians, the player and team staff only.
create table public.player_private (
  player_id uuid primary key,
  club_id uuid not null,
  birth_date date,
  phone text,
  email text,
  medical_notes text,
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);

create table public.team_staff (
  team_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null,
  role public.staff_role not null default 'coach',
  primary key (team_id, user_id),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade
);
create index on public.team_staff (user_id);

create table public.guardians (
  player_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null,
  primary key (player_id, user_id),
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);
create index on public.guardians (user_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- null = a club-wide event
  team_id uuid,
  type public.event_type not null,
  status public.event_status not null default 'scheduled',
  visibility public.visibility not null default 'public',
  title jsonb not null check (public.is_localized(title)),
  starts_at timestamptz not null,
  ends_at timestamptz,
  meet_at timestamptz,
  meet_point jsonb check (public.is_localized(meet_point)),
  location_name text,
  location_address text,
  kit jsonb check (public.is_localized(kit)),
  opponent text,
  is_home boolean,
  team_score int,
  opponent_score int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, club_id),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade
);
create index on public.events (club_id, starts_at);
create index on public.events (team_id, starts_at);

create table public.attendance (
  event_id uuid not null,
  player_id uuid not null,
  club_id uuid not null,
  status public.rsvp_status,
  reason public.absence_reason,
  note text,
  responded_by uuid references auth.users (id) on delete set null,
  responded_at timestamptz,
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users (id) on delete set null,
  primary key (event_id, player_id),
  foreign key (event_id, club_id) references public.events (id, club_id) on delete cascade,
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);
create index on public.attendance (player_id);

-- Per-game stat lines entered by coaches.
create table public.game_stats (
  event_id uuid not null,
  player_id uuid not null,
  club_id uuid not null,
  -- batting
  bat_g int not null default 0, ab int not null default 0, r int not null default 0, h int not null default 0,
  doubles int not null default 0, triples int not null default 0, hr int not null default 0, rbi int not null default 0,
  bb int not null default 0, hbp int not null default 0, sf int not null default 0, so int not null default 0, sb int not null default 0,
  -- pitching
  pit_g int not null default 0, outs int not null default 0, p_h int not null default 0, p_r int not null default 0,
  er int not null default 0, p_bb int not null default 0, p_so int not null default 0,
  w int not null default 0, l int not null default 0, sv int not null default 0,
  primary key (event_id, player_id),
  foreign key (event_id, club_id) references public.events (id, club_id) on delete cascade,
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);
create index on public.game_stats (player_id);

-- Season totals imported from before the club used Clubize (same columns as game_stats).
create table public.season_stats (
  player_id uuid not null,
  club_id uuid not null,
  season int not null,
  bat_g int not null default 0, ab int not null default 0, r int not null default 0, h int not null default 0,
  doubles int not null default 0, triples int not null default 0, hr int not null default 0, rbi int not null default 0,
  bb int not null default 0, hbp int not null default 0, sf int not null default 0, so int not null default 0, sb int not null default 0,
  pit_g int not null default 0, outs int not null default 0, p_h int not null default 0, p_r int not null default 0,
  er int not null default 0, p_bb int not null default 0, p_so int not null default 0,
  w int not null default 0, l int not null default 0, sv int not null default 0,
  primary key (player_id, season),
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  team_id uuid,
  kind public.post_kind not null default 'news',
  visibility public.visibility not null default 'public',
  title jsonb not null check (public.is_localized(title)),
  summary jsonb check (public.is_localized(summary)),
  body jsonb not null check (public.is_localized(body)),
  pinned boolean not null default false,
  requires_ack boolean not null default false,
  published_at timestamptz not null default now(),
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, club_id),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade,
  -- team-only posts need a team
  check (visibility <> 'team' or team_id is not null)
);
create index on public.posts (club_id, published_at desc);
create index on public.posts (team_id);

create table public.post_reads (
  post_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null,
  read_at timestamptz not null default now(),
  primary key (post_id, user_id),
  foreign key (post_id, club_id) references public.posts (id, club_id) on delete cascade
);
create index on public.post_reads (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.notification_kind not null default 'general',
  title jsonb not null check (public.is_localized(title)),
  body jsonb check (public.is_localized(body)),
  link_type text check (link_type in ('event', 'post')),
  link_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (user_id, created_at desc);

create table public.invite_codes (
  code text primary key check (code ~ '^[A-Z0-9]{6,12}$'),
  club_id uuid not null references public.clubs (id) on delete cascade,
  team_id uuid,
  role public.invite_role not null,
  expires_at timestamptz,
  max_uses int,
  uses int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade,
  check (role = 'member' or team_id is not null)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Season helper and stats view
-- ─────────────────────────────────────────────────────────────────────────────
-- Swiss seasons run spring to autumn; January and February still belong to the previous season.
create function public.season_of(ts timestamptz) returns int
language sql immutable as $$
  select case
    when extract(month from ts at time zone 'Europe/Zurich') <= 2
      then extract(year from ts at time zone 'Europe/Zurich')::int - 1
    else extract(year from ts at time zone 'Europe/Zurich')::int
  end
$$;

create view public.player_season_stats with (security_invoker = true) as
select player_id, club_id, season,
  sum(bat_g)::int as bat_g, sum(ab)::int as ab, sum(r)::int as r, sum(h)::int as h,
  sum(doubles)::int as doubles, sum(triples)::int as triples, sum(hr)::int as hr, sum(rbi)::int as rbi,
  sum(bb)::int as bb, sum(hbp)::int as hbp, sum(sf)::int as sf, sum(so)::int as so, sum(sb)::int as sb,
  sum(pit_g)::int as pit_g, sum(outs)::int as outs, sum(p_h)::int as p_h, sum(p_r)::int as p_r,
  sum(er)::int as er, sum(p_bb)::int as p_bb, sum(p_so)::int as p_so,
  sum(w)::int as w, sum(l)::int as l, sum(sv)::int as sv
from (
  select gs.player_id, gs.club_id, public.season_of(e.starts_at) as season,
    gs.bat_g, gs.ab, gs.r, gs.h, gs.doubles, gs.triples, gs.hr, gs.rbi, gs.bb, gs.hbp, gs.sf, gs.so, gs.sb,
    gs.pit_g, gs.outs, gs.p_h, gs.p_r, gs.er, gs.p_bb, gs.p_so, gs.w, gs.l, gs.sv
  from public.game_stats gs
  join public.events e on e.id = gs.event_id
  union all
  select player_id, club_id, season,
    bat_g, ab, r, h, doubles, triples, hr, rbi, bb, hbp, sf, so, sb,
    pit_g, outs, p_h, p_r, er, p_bb, p_so, w, l, sv
  from public.season_stats
) lines
group by player_id, club_id, season;

-- ─────────────────────────────────────────────────────────────────────────────
-- Permission helpers (security definer so policies don't recurse through RLS)
-- ─────────────────────────────────────────────────────────────────────────────
create function public.is_club_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id = p_club and m.user_id = (select auth.uid()) and m.role = 'club_admin'
  )
$$;

create function public.is_club_member(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = (select auth.uid()))
      or exists (select 1 from public.team_staff s where s.club_id = p_club and s.user_id = (select auth.uid()))
      or exists (select 1 from public.guardians g where g.club_id = p_club and g.user_id = (select auth.uid()))
      or exists (select 1 from public.players p where p.club_id = p_club and p.user_id = (select auth.uid()))
$$;

-- Coach, team admin, or club admin of the team's club.
create function public.is_team_staff(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_staff s where s.team_id = p_team and s.user_id = (select auth.uid()))
      or exists (
        select 1 from public.teams t
        join public.club_members m on m.club_id = t.club_id
        where t.id = p_team and m.user_id = (select auth.uid()) and m.role = 'club_admin'
      )
$$;

-- Staff, a guardian of a player on the team, or a player on the team.
create function public.is_team_member(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_team_staff(p_team)
      or exists (
        select 1 from public.guardians g join public.players p on p.id = g.player_id
        where p.team_id = p_team and g.user_id = (select auth.uid())
      )
      or exists (select 1 from public.players p where p.team_id = p_team and p.user_id = (select auth.uid()))
$$;

-- Guardian of the player, the player themself, or staff of the player's team.
create function public.can_manage_player(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.guardians g where g.player_id = p_player and g.user_id = (select auth.uid()))
      or exists (select 1 from public.players p where p.id = p_player and p.user_id = (select auth.uid()))
      or exists (select 1 from public.players p where p.id = p_player and public.is_team_staff(p.team_id))
$$;

create function public.team_of_player(p_player uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.players where id = p_player
$$;

create function public.can_see_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e join public.clubs c on c.id = e.club_id
    where e.id = p_event and (
      (e.visibility = 'public' and c.status = 'active')
      or public.is_club_admin(e.club_id)
      or (e.team_id is null and public.is_club_member(e.club_id))
      or (e.visibility = 'members' and public.is_club_member(e.club_id))
      or (e.team_id is not null and public.is_team_member(e.team_id))
    )
  )
$$;

-- Table privileges for the Data API roles. RLS below decides which rows they reach.
-- (Spelled out so the migration does not depend on a project's default privileges.)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row level security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.clubs enable row level security;
alter table public.profiles enable row level security;
alter table public.club_members enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.player_private enable row level security;
alter table public.team_staff enable row level security;
alter table public.guardians enable row level security;
alter table public.events enable row level security;
alter table public.attendance enable row level security;
alter table public.game_stats enable row level security;
alter table public.season_stats enable row level security;
alter table public.posts enable row level security;
alter table public.post_reads enable row level security;
alter table public.notifications enable row level security;
alter table public.invite_codes enable row level security;

-- clubs: public directory of active clubs (for "find your club"); only club admins edit.
create policy clubs_select on public.clubs for select to anon, authenticated
  using (status = 'active' or public.is_club_member(id));
create policy clubs_update on public.clubs for update to authenticated
  using (public.is_club_admin(id)) with check (public.is_club_admin(id));

-- profiles: your own.
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- club_members: your own memberships; club admins manage their club.
create policy club_members_select on public.club_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_club_admin(club_id));
create policy club_members_write on public.club_members for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- teams: public info of active clubs.
create policy teams_select on public.teams for select to anon, authenticated
  using (exists (select 1 from public.clubs c where c.id = club_id and c.status = 'active') or public.is_club_member(club_id));
create policy teams_write on public.teams for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- players: roster (number, position, approved photo) visible to members of the same club only.
create policy players_select on public.players for select to authenticated using (public.is_club_member(club_id));
create policy players_write on public.players for all to authenticated
  using (public.is_team_staff(team_id)) with check (public.is_team_staff(team_id));

-- player_private: guardians, the player, team staff.
create policy player_private_select on public.player_private for select to authenticated
  using (public.can_manage_player(player_id));
create policy player_private_update on public.player_private for update to authenticated
  using (public.can_manage_player(player_id)) with check (public.can_manage_player(player_id));
create policy player_private_insert on public.player_private for insert to authenticated
  with check (public.is_team_staff(public.team_of_player(player_id)));
create policy player_private_delete on public.player_private for delete to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)));

-- team_staff: club members can see who coaches which team; club admins assign.
create policy team_staff_select on public.team_staff for select to authenticated using (public.is_club_member(club_id));
create policy team_staff_write on public.team_staff for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- guardians: your own links; staff of the player's team see and manage them.
create policy guardians_select on public.guardians for select to authenticated
  using (user_id = (select auth.uid()) or public.is_team_staff(public.team_of_player(player_id)));
create policy guardians_write on public.guardians for all to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)))
  with check (public.is_team_staff(public.team_of_player(player_id)));

-- events
create policy events_select on public.events for select to anon, authenticated using (public.can_see_event(id));
create policy events_write on public.events for all to authenticated
  using (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end)
  with check (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end);

-- attendance: read your own children's rows, or the whole team as staff. Writes go through set_rsvp / set_check_in.
create policy attendance_select on public.attendance for select to authenticated using (public.can_manage_player(player_id));

-- stats: members of the club see them; staff of the player's team write them.
create policy game_stats_select on public.game_stats for select to authenticated using (public.is_club_member(club_id));
create policy game_stats_write on public.game_stats for all to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)))
  with check (public.is_team_staff(public.team_of_player(player_id)));
create policy season_stats_select on public.season_stats for select to authenticated using (public.is_club_member(club_id));
create policy season_stats_write on public.season_stats for all to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)))
  with check (public.is_team_staff(public.team_of_player(player_id)));

-- posts
create policy posts_select on public.posts for select to anon, authenticated using (
  (visibility = 'public' and published_at <= now()
    and exists (select 1 from public.clubs c where c.id = club_id and c.status = 'active'))
  or (visibility = 'members' and published_at <= now() and public.is_club_member(club_id))
  or (visibility = 'team' and published_at <= now() and public.is_team_member(team_id))
  or public.is_club_admin(club_id)
  or (team_id is not null and public.is_team_staff(team_id))
);
create policy posts_write on public.posts for all to authenticated
  using (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end)
  with check (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end);

-- post_reads: confirm your own read of a post you can see; staff use post_read_receipt().
create policy post_reads_select on public.post_reads for select to authenticated using (user_id = (select auth.uid()));
create policy post_reads_insert on public.post_reads for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.club_id = post_reads.club_id)
);

-- notifications: only your own; you may only change read_at (column grant below).
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

-- invite_codes: staff of the team (or club admins) manage; everyone else redeems via redeem_invite().
create policy invite_codes_select on public.invite_codes for select to authenticated using (
  case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end
);
create policy invite_codes_write on public.invite_codes for all to authenticated
  using (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end)
  with check (case when team_id is null then public.is_club_admin(club_id) else public.is_team_staff(team_id) end);

-- Anonymous visitors only ever read.
revoke insert, update, delete on all tables in schema public from anon;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- Reply to an event for a player you are a guardian of (or yourself, or as staff).
create function public.set_rsvp(
  p_event uuid, p_player uuid, p_status public.rsvp_status, p_reason public.absence_reason default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events;
  v_player public.players;
begin
  select * into v_event from public.events where id = p_event;
  select * into v_player from public.players where id = p_player;
  if v_event.id is null or v_player.id is null or v_event.club_id <> v_player.club_id then
    raise exception 'event or player not found' using errcode = 'P0002';
  end if;
  if v_event.team_id is not null and v_event.team_id <> v_player.team_id then
    raise exception 'player is not on this team' using errcode = '22023';
  end if;
  if not public.can_manage_player(p_player) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.attendance (event_id, player_id, club_id, status, reason, responded_by, responded_at)
  values (p_event, p_player, v_event.club_id, p_status,
          case when p_status = 'absent' then p_reason end, (select auth.uid()), now())
  on conflict (event_id, player_id) do update
    set status = excluded.status, reason = excluded.reason,
        responded_by = excluded.responded_by, responded_at = excluded.responded_at;
end;
$$;

-- Coaches tick off who showed up.
create function public.set_check_in(p_event uuid, p_player uuid, p_present boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events;
  v_player public.players;
begin
  select * into v_event from public.events where id = p_event;
  select * into v_player from public.players where id = p_player;
  if v_event.id is null or v_player.id is null or v_event.club_id <> v_player.club_id then
    raise exception 'event or player not found' using errcode = 'P0002';
  end if;
  if not public.is_team_staff(v_player.team_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.attendance (event_id, player_id, club_id, checked_in, checked_in_at, checked_in_by)
  values (p_event, p_player, v_event.club_id, p_present, case when p_present then now() end, (select auth.uid()))
  on conflict (event_id, player_id) do update
    set checked_in = excluded.checked_in, checked_in_at = excluded.checked_in_at, checked_in_by = excluded.checked_in_by;
end;
$$;

-- Counts for the coach's attendance card.
create function public.attendance_summary(p_event uuid)
returns table (going int, absent int, maybe int, no_reply int, total int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_team uuid;
begin
  select team_id into v_team from public.events where id = p_event;
  if v_team is null or not public.is_team_staff(v_team) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select
    count(*) filter (where a.status = 'going')::int,
    count(*) filter (where a.status = 'absent')::int,
    count(*) filter (where a.status = 'maybe')::int,
    count(*) filter (where a.status is null)::int,
    count(*)::int
  from public.players p
  left join public.attendance a on a.player_id = p.id and a.event_id = p_event
  where p.team_id = v_team;
end;
$$;

-- "Read by 18 of 24" for a notice that needs confirmation. Audience = guardians and players with accounts.
create function public.post_read_receipt(p_post uuid) returns table (read_by int, audience int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_post public.posts;
begin
  select * into v_post from public.posts where id = p_post;
  if v_post.id is null or v_post.team_id is null or not public.is_team_staff(v_post.team_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with audience as (
    select g.user_id from public.guardians g join public.players p on p.id = g.player_id where p.team_id = v_post.team_id
    union
    select p.user_id from public.players p where p.team_id = v_post.team_id and p.user_id is not null
  )
  select
    (select count(*) from public.post_reads r where r.post_id = p_post and r.user_id in (select user_id from audience))::int,
    (select count(*) from audience)::int;
end;
$$;

-- Join a club (and optionally a team) with an invite code. Parents name the child they are linking.
create function public.redeem_invite(p_code text, p_player uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.invite_codes;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into v_invite from public.invite_codes where code = upper(p_code) for update;
  if v_invite.code is null
     or (v_invite.expires_at is not null and v_invite.expires_at < now())
     or (v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses) then
    raise exception 'invalid or expired code' using errcode = '22023';
  end if;

  insert into public.club_members (club_id, user_id) values (v_invite.club_id, v_uid) on conflict do nothing;

  if v_invite.role = 'coach' then
    insert into public.team_staff (team_id, user_id, club_id, role)
    values (v_invite.team_id, v_uid, v_invite.club_id, 'coach') on conflict do nothing;
  elsif v_invite.role in ('parent', 'player') then
    if p_player is null or not exists (
      select 1 from public.players where id = p_player and team_id = v_invite.team_id
    ) then
      raise exception 'choose a player on this team' using errcode = '22023';
    end if;
    if v_invite.role = 'parent' then
      insert into public.guardians (player_id, user_id, club_id)
      values (p_player, v_uid, v_invite.club_id) on conflict do nothing;
    else
      update public.players set user_id = v_uid where id = p_player and user_id is null;
    end if;
  end if;

  update public.invite_codes set uses = uses + 1 where code = v_invite.code;
  return v_invite.club_id;
end;
$$;

-- App Store rule 5.1.1(v): accounts must be deletable from inside the app.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

revoke execute on function public.set_rsvp, public.set_check_in, public.attendance_summary,
  public.post_read_receipt, public.redeem_invite, public.delete_my_account from public, anon;
grant execute on function public.set_rsvp, public.set_check_in, public.attendance_summary,
  public.post_read_receipt, public.redeem_invite, public.delete_my_account to authenticated;

-- New auth users get a profile row.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Clubs the signed-in user belongs to (the clubs table itself also lists every active club).
create function public.my_clubs() returns setof public.clubs
language sql stable security definer set search_path = '' as $$
  select c.* from public.clubs c where public.is_club_member(c.id) order by c.name
$$;
revoke execute on function public.my_clubs from public, anon;
grant execute on function public.my_clubs to authenticated;

-- Hardening after the full review (Supabase security and performance advisors).
--
-- What this migration changes:
--   • release_push_token: a phone whose last user signed out offline still carried their
--     push token. The next user signed in on that phone releases it, so the last user's
--     messages stop arriving there.
--   • prune_push_tokens: tokens of phones that haven't opened the app for 180 days are
--     removed (the app refreshes its token on every start). Runs daily with pg_cron.
--   • Guests (not signed in) can no longer call internal helper functions they don't need.
--     The ones guest policies use (public posts, events, clubs, teams, avatars) stay.
--   • Trigger functions can't be called as RPCs.
--   • Guests lose write grants on the sports and judo tables (RLS blocked them already).
--   • Fixed search_path on the small helper functions.
--   • Indexes on foreign keys, so lookups and deletes stay fast as clubs grow.
--
-- Safe to run more than once. Run after 20261214180000_add_children.sql.

-- ── Push tokens ─────────────────────────────────────────────────────────────
create or replace function public.release_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  -- Never the caller's own registration: if this phone already registered for the caller,
  -- the token is settled.
  delete from public.push_tokens where token = p_token and user_id <> (select auth.uid());
end;
$$;
revoke execute on function public.release_push_token(text) from public, anon;
grant execute on function public.release_push_token(text) to authenticated;

create or replace function public.prune_push_tokens() returns int
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.push_tokens where updated_at < now() - interval '180 days' returning 1
  )
  select count(*)::int from gone
$$;
revoke execute on function public.prune_push_tokens() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('prune-push-tokens', '30 3 * * *', 'select public.prune_push_tokens()');
  end if;
end;
$$;

-- ── Functions guests don't need ─────────────────────────────────────────────
-- Kept for guests because their policies call them: is_club_admin, is_club_member,
-- is_team_staff, is_team_member, can_see_event, can_view_avatar.
revoke execute on function
  public.is_minor(uuid),
  public.can_consent_photo(uuid),
  public.shares_club(uuid),
  public.can_upload_avatar(text),
  public.can_delete_avatar(text),
  public.can_manage_player(uuid),
  public.team_of_player(uuid)
from public, anon;
grant execute on function
  public.is_minor(uuid),
  public.can_consent_photo(uuid),
  public.shares_club(uuid),
  public.can_upload_avatar(text),
  public.can_delete_avatar(text),
  public.can_manage_player(uuid),
  public.team_of_player(uuid)
to authenticated;

-- Trigger functions run from their triggers only.
revoke execute on function
  public.handle_new_user(),
  public.check_team_sport(),
  public.sync_head_coach_name()
from public, anon, authenticated;

-- ── Table grants ────────────────────────────────────────────────────────────
revoke insert, update, delete, truncate on public.sports, public.judo_grades, public.judo_grade_rules, public.judo_profiles from anon;

-- ── Fixed search_path on helpers ────────────────────────────────────────────
alter function public.club_datetime(timestamptz) set search_path = '';
alter function public.uuid_or_null(text) set search_path = '';
alter function public.is_localized(jsonb) set search_path = '';
alter function public.season_of(timestamptz) set search_path = '';
alter function public.judo_grade_rank(text) set search_path = '';

-- ── Indexes on foreign keys ─────────────────────────────────────────────────
create index if not exists attendance_checked_in_by_fk_idx on public.attendance (checked_in_by);
create index if not exists attendance_event_id_club_id_fk_idx on public.attendance (event_id, club_id);
create index if not exists attendance_player_id_club_id_fk_idx on public.attendance (player_id, club_id);
create index if not exists attendance_responded_by_fk_idx on public.attendance (responded_by);
create index if not exists events_created_by_fk_idx on public.events (created_by);
create index if not exists events_team_id_club_id_fk_idx on public.events (team_id, club_id);
create index if not exists game_stats_event_id_club_id_fk_idx on public.game_stats (event_id, club_id);
create index if not exists game_stats_player_id_club_id_fk_idx on public.game_stats (player_id, club_id);
create index if not exists guardians_player_id_club_id_fk_idx on public.guardians (player_id, club_id);
create index if not exists invite_codes_club_id_fk_idx on public.invite_codes (club_id);
create index if not exists invite_codes_created_by_fk_idx on public.invite_codes (created_by);
create index if not exists invite_codes_team_id_club_id_fk_idx on public.invite_codes (team_id, club_id);
create index if not exists join_requests_decided_by_fk_idx on public.join_requests (decided_by);
create index if not exists join_requests_team_id_club_id_fk_idx on public.join_requests (team_id, club_id);
create index if not exists join_requests_user_id_fk_idx on public.join_requests (user_id);
create index if not exists judo_grades_created_by_fk_idx on public.judo_grades (created_by);
create index if not exists judo_grades_player_id_club_id_fk_idx on public.judo_grades (player_id, club_id);
create index if not exists judo_profiles_player_id_club_id_fk_idx on public.judo_profiles (player_id, club_id);
create index if not exists notifications_club_id_fk_idx on public.notifications (club_id);
create index if not exists player_private_player_id_club_id_fk_idx on public.player_private (player_id, club_id);
create index if not exists players_photo_decided_by_fk_idx on public.players (photo_decided_by);
create index if not exists players_team_id_club_id_fk_idx on public.players (team_id, club_id);
create index if not exists post_reads_post_id_club_id_fk_idx on public.post_reads (post_id, club_id);
create index if not exists posts_author_id_fk_idx on public.posts (author_id);
create index if not exists posts_team_id_club_id_fk_idx on public.posts (team_id, club_id);
create index if not exists season_stats_player_id_club_id_fk_idx on public.season_stats (player_id, club_id);
create index if not exists team_staff_team_id_club_id_fk_idx on public.team_staff (team_id, club_id);
create index if not exists teams_sport_fk_idx on public.teams (sport);

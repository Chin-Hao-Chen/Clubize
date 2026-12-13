-- Push notifications through the Expo Push Service.
--
-- Every row inserted into public.notifications (by the triggers for events, posts and join
-- requests) is also sent as a push message to the recipient's phones, in the language
-- set in their profile. Sending uses pg_net (an extension Supabase ships), so no Edge
-- Function has to be deployed. Without pg_net (local tests) nothing is sent.
--
-- Phones register an Expo push token after the user allows notifications; switching push off
-- in the app (or signing out) removes the token. Tokens are personal data and are deleted
-- with the account.

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon;
revoke insert, update, delete on public.push_tokens from authenticated;
grant select on public.push_tokens to authenticated;
create policy push_tokens_select on public.push_tokens for select to authenticated using (user_id = (select auth.uid()));

-- A phone signs in: its token now belongs to this user (a shared family phone moves along).
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into public.push_tokens (token, user_id, platform) values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid())
$$;

-- Push messages for a set of notifications: one per recipient's phone, in the recipient's
-- language, with the unread count as the app badge.
create function public.push_messages(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'to', t.token,
    'title', coalesce(n.title ->> coalesce(p.locale, 'en'), n.title ->> 'en'),
    'body', coalesce(n.body ->> coalesce(p.locale, 'en'), n.body ->> 'en'),
    'sound', 'default',
    'channelId', 'default',
    'badge', (select count(*) from public.notifications u where u.user_id = n.user_id and u.read_at is null),
    'data', jsonb_build_object('notificationId', n.id, 'clubId', n.club_id, 'linkType', n.link_type, 'linkId', n.link_id)
  )) order by n.created_at, t.token), '[]'::jsonb)
  from public.notifications n
  join public.push_tokens t on t.user_id = n.user_id
  left join public.profiles p on p.id = n.user_id
  where n.id = any (p_ids)
$$;

-- Sends the messages, at most 100 per request (Expo's limit). pg_net queues the requests
-- and sends them after the transaction commits, so a slow network never blocks a coach.
create function public.send_push(p_ids uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_messages jsonb := public.push_messages(p_ids);
  v_total int := jsonb_array_length(v_messages);
  v_from int := 0;
begin
  if v_total = 0 or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    return 0;
  end if;
  while v_from < v_total loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send',
      (select jsonb_agg(m) from jsonb_array_elements(v_messages) with ordinality as x(m, i) where i > v_from and i <= v_from + 100),
      '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
    v_from := v_from + 100;
  end loop;
  return v_total;
end;
$$;

create function public.on_notifications_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.send_push(array(select id from inserted));
  return null;
end;
$$;

create trigger notifications_push after insert on public.notifications
  referencing new table as inserted
  for each statement execute function public.on_notifications_inserted();

-- The app keeps the profile language in step with the language chosen in Me.
create function public.set_my_locale(p_locale text) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set locale = p_locale where id = (select auth.uid()) and p_locale in ('en', 'fr', 'de', 'ja')
$$;

revoke execute on function public.push_messages, public.send_push, public.on_notifications_inserted from public, anon, authenticated;
revoke execute on function public.register_push_token, public.unregister_push_token, public.set_my_locale from public, anon;
grant execute on function public.register_push_token, public.unregister_push_token, public.set_my_locale to authenticated;

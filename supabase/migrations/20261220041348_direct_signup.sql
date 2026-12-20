-- Only the signup function's server identity can consume the quota.
create table private.signup_windows(
 bucket text primary key, starts timestamptz not null, attempts int not null
);
alter table private.signup_windows enable row level security;
revoke all on private.signup_windows from public,anon,authenticated;
grant usage on schema private to service_role;
grant select,insert,update,delete on private.signup_windows to service_role;
create function public.allow_arena_signup(source_ip text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n int; k text;
begin
 delete from private.signup_windows where starts < now()-interval '30 minutes';
 foreach k in array array['global',md5(source_ip)] loop
  insert into private.signup_windows as s values(k,now(),1)
  on conflict(bucket) do update set
   attempts=case when s.starts<now()-interval '10 minutes' then 1 else s.attempts+1 end,
   starts=case when s.starts<now()-interval '10 minutes' then now() else s.starts end
  returning attempts into n;
  if n>(case when k='global' then 200 else 12 end) then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function public.allow_arena_signup(text) from public,anon,authenticated;
grant execute on function public.allow_arena_signup(text) to service_role;

-- Auto-confirmation does not prove ownership of the email address.
alter table public.team_players add column linked_user_id uuid references auth.users(id) on delete set null;
create index player_link on public.team_players(linked_user_id);
create or replace function private.my_entries() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(t.id,p.player_id),'{}'::jsonb)
 from public.team_players p join public.tournaments t on t.id=p.tournament_id
 join public.teams b on b.id=p.team_id join auth.users u on u.id=auth.uid()
 where t.status='published' and lower(trim(p.email))=lower(u.email)
 and (p.linked_user_id=u.id or b.captain_user_id=u.id or
 (u.email_confirmed_at is not null and coalesce(u.raw_app_meta_data->>'arena_direct','false')<>'true'))
$$;
create or replace function private.player_cards(event_id uuid) returns table(player_id text,full_name text,team_name text,is_captain boolean)
language sql stable security definer set search_path='' as $$
 select p.player_id,p.full_name,b.team_name,p.is_captain
 from public.team_players p join public.teams b on b.id=p.team_id join public.tournaments t on t.id=b.tournament_id
 join auth.users u on u.id=auth.uid()
 where t.id=event_id and (t.host_user_id=u.id or (t.status='published' and
 (b.captain_user_id=u.id or (lower(trim(p.email))=lower(u.email) and
 (p.linked_user_id=u.id or (u.email_confirmed_at is not null and coalesce(u.raw_app_meta_data->>'arena_direct','false')<>'true'))))))
 order by b.created_at,p.is_captain desc,p.full_name
$$;
create function private.link_player(code text) returns uuid language plpgsql security definer set search_path='' as $$
declare event_id uuid;
begin
 update public.team_players p set linked_user_id=auth.uid()
 from public.tournaments t,auth.users u
 where t.id=p.tournament_id and t.status='published' and u.id=auth.uid()
 and lower(trim(p.email))=lower(u.email) and p.player_id=upper(trim(code))
 and (p.linked_user_id is null or p.linked_user_id=u.id)
 returning p.tournament_id into event_id;
 return event_id;
end $$;
create function public.link_player(code text) returns uuid language sql security invoker set search_path='' as $$select private.link_player(code)$$;
revoke all on function private.link_player(text),public.link_player(text) from public,anon;
grant execute on function private.link_player(text),public.link_player(text) to authenticated;

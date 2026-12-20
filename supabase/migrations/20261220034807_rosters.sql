-- The original players_per_team column is the upper bound.
alter table public.tournaments add column min_players int;
update public.tournaments set min_players=players_per_team;
alter table public.tournaments alter column min_players set not null,
 add constraint roster_bounds check(min_players between 1 and players_per_team);
grant insert(min_players),update(min_players) on public.tournaments to authenticated;
create or replace function private.guard_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.min_players:=coalesce(new.min_players,new.players_per_team);
 if tg_op='UPDATE' and old.registered>0 and (new.players_per_team<>old.players_per_team or new.min_players<>old.min_players) then
  raise exception 'Roster limits are locked after the first registration';
 end if;
 select full_name into new.host_name from public.profiles where id=new.host_user_id;
 new.updated_at=clock_timestamp();
 return new;
end $$;
alter table public.teams drop constraint teams_tournament_id_fkey,
 add constraint teams_tournament_id_fkey foreign key(tournament_id) references public.tournaments(id) on delete cascade,
 add constraint team_event unique(id,tournament_id);
alter table public.team_players drop constraint team_players_team_id_fkey,
 add column tournament_id uuid not null,
 add column dob date not null,
 add column is_captain boolean not null default false,
 add column player_id text not null default ('AO-'||upper(left(replace(gen_random_uuid()::text,'-',''),12))) unique,
 add constraint player_team foreign key(team_id,tournament_id) references public.teams(id,tournament_id) on delete cascade;
create unique index one_captain on public.team_players(team_id) where is_captain;
create unique index event_player on public.team_players(tournament_id,lower(trim(email)));
create or replace function private.register_team(event_id uuid, entry jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare t public.tournaments; tid uuid; uid uuid:=auth.uid(); captain jsonb:=entry->'players'->0;
begin
 select * into t from public.tournaments where id=event_id for update;
 if uid is null or not found or t.status<>'published' or t.closed or clock_timestamp()<t.registration_start or clock_timestamp()>=t.registration_deadline then raise exception 'Registration unavailable'; end if;
 if t.registered>=t.maximum_teams then raise exception 'Tournament full'; end if;
 if coalesce(jsonb_array_length(entry->'players'),0) not between t.min_players and t.players_per_team then raise exception 'Wrong roster size'; end if;
 if exists(select from jsonb_array_elements(entry->'players') e where coalesce(e->>'dob','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or extract(year from age(current_date,(e->>'dob')::date)) not between 1 and 120) then raise exception 'Invalid date of birth'; end if;
 insert into public.teams(tournament_id,captain_user_id,team_name,captain_name,captain_email,captain_phone)
 values(event_id,uid,entry->>'team_name',captain->>'full_name',captain->>'email',captain->>'phone') returning id into tid;
 insert into public.team_players(team_id,tournament_id,full_name,email,phone,dob,age,is_captain)
 select tid,event_id,p->>'full_name',p->>'email',p->>'phone',(p->>'dob')::date,extract(year from age(current_date,(p->>'dob')::date)),i=1
 from jsonb_array_elements(entry->'players') with ordinality as a(p,i);
 update public.tournaments set registered=registered+1 where id=event_id;
 return tid;
end $$;
create function private.player_cards(event_id uuid) returns table(player_id text,full_name text,team_name text,is_captain boolean)
language sql stable security definer set search_path='' as $$
 select p.player_id,p.full_name,b.team_name,p.is_captain
 from public.team_players p join public.teams b on b.id=p.team_id join public.tournaments t on t.id=b.tournament_id
 join auth.users u on u.id=auth.uid()
 where t.id=event_id and (t.host_user_id=u.id or (t.status='published' and
 (b.captain_user_id=u.id or (u.email_confirmed_at is not null and lower(trim(p.email))=lower(u.email)))))
 order by b.created_at,p.is_captain desc,p.full_name
$$;
create function public.player_cards(event_id uuid) returns table(player_id text,full_name text,team_name text,is_captain boolean)
language sql stable security invoker set search_path='' as $$select * from private.player_cards(event_id)$$;
drop policy empty_drafts on public.tournaments;
revoke delete on public.tournaments from authenticated;
create function private.delete_event(event_id uuid,confirmation text,version_at timestamptz) returns text
language plpgsql security definer set search_path='' as $$
declare poster text;
begin
 delete from public.tournaments where id=event_id and host_user_id=auth.uid() and tournament_name=confirmation and updated_at=version_at returning poster_url into poster;
 if poster is null then raise exception 'Name mismatch or tournament changed. Refresh and try again.'; end if;
 return poster;
end $$;
create function public.delete_event(event_id uuid,confirmation text,version_at timestamptz) returns text language sql security invoker set search_path='' as $$select private.delete_event(event_id,confirmation,version_at)$$;
revoke all on function private.delete_event(uuid,text,timestamptz),public.delete_event(uuid,text,timestamptz),private.player_cards(uuid),public.player_cards(uuid) from public,anon;
grant execute on function private.delete_event(uuid,text,timestamptz),public.delete_event(uuid,text,timestamptz),private.player_cards(uuid),public.player_cards(uuid) to authenticated;

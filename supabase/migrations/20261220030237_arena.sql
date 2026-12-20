create schema if not exists private;
create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 full_name text not null check(length(trim(full_name)) between 1 and 100),
 email text, profile_picture text, phone text,
 created_at timestamptz default now(), updated_at timestamptz default now()
);
create function private.sync_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name,email,profile_picture)
 values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Arena member'),100),new.email,new.raw_user_meta_data->>'avatar_url')
 on conflict(id) do update set email=new.email,updated_at=now();
 return new;
end $$;
create trigger sync_profile after insert or update of email on auth.users for each row execute function private.sync_user();
create table public.tournaments(
 id uuid primary key default gen_random_uuid(),host_user_id uuid not null default auth.uid() references public.profiles,
 host_name text not null,tournament_name text not null check(length(trim(tournament_name)) between 2 and 120),
 description text not null check(length(trim(description)) between 1 and 3000),
 poster_url text not null check(poster_url like host_user_id::text||'/%' and poster_url ~ '^[a-f0-9-]+/[a-f0-9-]+\.webp$'),
 sport text not null check(length(trim(sport)) between 1 and 60), location text not null check(length(trim(location)) between 1 and 200),
 maps_link text not null check(maps_link ~ '^https://((www\.|maps\.)?google\.com/maps|maps\.google\.com/|maps\.app\.goo\.gl/|goo\.gl/maps/)'),
 start_date date not null,end_date date not null, registration_start timestamptz not null,registration_deadline timestamptz not null,
 check(end_date>=start_date and registration_start<registration_deadline and registration_deadline < ((start_date+1)::timestamp at time zone 'UTC')),
 match_timings text check(length(match_timings)<=150),
 tournament_format text not null check(tournament_format in ('League','Knockout','Hybrid')),
 players_per_team int not null check(players_per_team between 1 and 100),
 maximum_teams int not null check(maximum_teams between 1 and 10000),
 registered int not null default 0 check(registered between 0 and maximum_teams),
 registration_fee numeric(10,2) not null default 0 check(registration_fee>=0),
 status text not null check(status in ('draft','published')), closed boolean not null default false,
 created_at timestamptz default now(), updated_at timestamptz default now());
create index hosted on public.tournaments(host_user_id);
create index discovery on public.tournaments(status,start_date);
create table public.teams(
 id uuid primary key default gen_random_uuid(), tournament_id uuid not null references public.tournaments,
 captain_user_id uuid not null references public.profiles, team_name text not null check(length(trim(team_name)) between 2 and 100),
 captain_name text not null check(length(trim(captain_name)) between 2 and 100),
 captain_email text not null check(captain_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and length(captain_email)<=254),
 captain_phone text not null check(captain_phone ~ '^\+?[0-9]{7,15}$'),
 registration_status text default 'Confirmed', created_at timestamptz default now());
create unique index team_once on public.teams(tournament_id,lower(regexp_replace(trim(team_name),'\s+',' ','g')));
create index captains on public.teams(captain_user_id);
create table public.team_players(
 id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams,
 full_name text not null check(length(trim(full_name)) between 2 and 100),
 email text not null check(email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and length(email)<=254),
 phone text not null check(phone ~ '^\+?[0-9]{7,15}$'), age int not null check(age between 1 and 120),created_at timestamptz default now());
create unique index player_once on public.team_players(team_id,lower(trim(email)));
alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.teams enable row level security;
alter table public.team_players enable row level security;
revoke all on public.profiles,public.tournaments,public.teams,public.team_players from public,anon,authenticated;
grant select on public.profiles,public.tournaments,public.teams,public.team_players to authenticated;
grant update(full_name,profile_picture,phone) on public.profiles to authenticated;
grant insert(tournament_name,description,poster_url,sport,location,maps_link,start_date,end_date,registration_start,registration_deadline,match_timings,tournament_format,players_per_team,maximum_teams,registration_fee,status,closed),
update(tournament_name,description,poster_url,sport,location,maps_link,start_date,end_date,registration_start,registration_deadline,match_timings,tournament_format,players_per_team,maximum_teams,registration_fee,status,closed),delete on public.tournaments to authenticated;
create policy self_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy self_edit on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy visible on public.tournaments for select to authenticated using(status='published' or host_user_id=(select auth.uid()));
create policy host_create on public.tournaments for insert to authenticated with check(host_user_id=(select auth.uid()));
create policy host_update on public.tournaments for update to authenticated using(host_user_id=(select auth.uid())) with check(host_user_id=(select auth.uid()));
create policy empty_drafts on public.tournaments for delete to authenticated using(host_user_id=(select auth.uid()) and registered=0 and status='draft');
create policy host_teams on public.teams for select to authenticated using(exists(select from public.tournaments t where t.id=tournament_id and t.host_user_id=(select auth.uid())));
create policy host_players on public.team_players for select to authenticated using(exists(select from public.teams t where t.id=team_id));
create function private.guard_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.registered>0 and new.players_per_team<>old.players_per_team then raise exception 'Roster size is locked'; end if;
 select full_name into new.host_name from public.profiles where id=new.host_user_id;
 new.updated_at=now();
 return new;
end $$;
create trigger guard_event before insert or update on public.tournaments for each row execute function private.guard_event();
create function private.register_team(event_id uuid, entry jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare t public.tournaments; tid uuid; uid uuid:=auth.uid();
begin
 select * into t from public.tournaments where id=event_id for update;
 if uid is null or not found or t.status<>'published' or t.closed or clock_timestamp()<t.registration_start or clock_timestamp()>=t.registration_deadline then raise exception 'Registration unavailable'; end if;
 if t.registered>=t.maximum_teams then raise exception 'Tournament full'; end if;
 if jsonb_array_length(entry->'players') is distinct from t.players_per_team then raise exception 'Wrong roster size'; end if;
 insert into public.teams(tournament_id,captain_user_id,team_name,captain_name,captain_email,captain_phone)
 values(event_id,uid,entry->>'team_name',entry->>'captain_name',entry->>'captain_email',entry->>'captain_phone') returning id into tid;
 insert into public.team_players(team_id,full_name,email,phone,age)
 select tid,p.full_name,p.email,p.phone,p.age from jsonb_to_recordset(entry->'players') p(full_name text,email text,phone text,age int);
 update public.tournaments set registered=registered+1 where id=event_id;
 return tid;
end $$;
create function public.register_team(event_id uuid,entry jsonb) returns uuid language sql security invoker set search_path='' as $$ select private.register_team(event_id,entry) $$;
revoke all on function public.register_team(uuid,jsonb),private.register_team(uuid,jsonb),private.guard_event(),private.sync_user() from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function public.register_team(uuid,jsonb),private.register_team(uuid,jsonb) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('posters','posters',false,5242880,array['image/webp']);
create policy upload_own on storage.objects for insert to authenticated with check(bucket_id='posters' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy see_posters on storage.objects for select to authenticated using(bucket_id='posters' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select from public.tournaments t where t.poster_url=name and t.status='published')));
create policy remove_unused on storage.objects for delete to authenticated using(bucket_id='posters' and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select from public.tournaments t where t.poster_url=name));

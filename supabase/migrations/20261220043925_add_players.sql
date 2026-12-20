-- Keep the submitting account distinct from captain reassignment.
alter table public.teams add column registered_by uuid references public.profiles(id) default auth.uid();
update public.teams set registered_by=captain_user_id where registered_by is null;
create index teams_registrant on public.teams(registered_by);
create function private.my_rosters() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'team_id',b.id,'team_name',b.team_name,'event_id',t.id,'tournament_name',t.tournament_name,
  'count',(select count(*) from public.team_players p where p.team_id=b.id),
  'max',t.players_per_team,'min',t.min_players,'deadline',t.registration_deadline,
  'open',not t.closed and now()>=t.registration_start and now()<t.registration_deadline,
  'status',b.registration_status
 ) order by t.start_date,b.created_at),'[]'::jsonb)
 from public.teams b join public.tournaments t on t.id=b.tournament_id
 where b.registered_by=auth.uid() and t.status='published'
$$;
create function public.my_rosters() returns jsonb language sql stable security invoker set search_path='' as $$select private.my_rosters()$$;
create function private.add_player(event_id uuid, roster_id uuid, player jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare t public.tournaments; b public.teams; n int; birth date; years int; code text;
begin
 if auth.uid() is null or not exists(select 1 from public.teams where id=roster_id and tournament_id=event_id and registered_by=auth.uid()) then
  raise exception 'Only the team registrant can add players';
 end if;
 select * into t from public.tournaments where id=event_id for update;
 if not found or t.status<>'published' or t.closed or clock_timestamp()<t.registration_start or clock_timestamp()>=t.registration_deadline then raise exception 'Registration is closed'; end if;
 select * into b from public.teams where id=roster_id and tournament_id=t.id and registered_by=auth.uid() for update;
 if not found then raise exception 'Team unavailable'; end if;
 select count(*) into n from public.team_players where team_id=b.id;
 if n>=t.players_per_team then raise exception 'Team has reached the player limit'; end if;
 if coalesce(player->>'dob','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid date of birth'; end if;
 birth:=(player->>'dob')::date;
 years:=extract(year from age(current_date,birth));
 if years not between 1 and 120 then raise exception 'Invalid date of birth'; end if;
 insert into public.team_players(team_id,tournament_id,full_name,email,phone,dob,age,is_captain)
 values(b.id,t.id,trim(player->>'full_name'),trim(player->>'email'),player->>'phone',birth,years,false)
 returning player_id into code;
 update public.teams set registration_status=case when n+1>=t.min_players then 'Confirmed' else 'Incomplete' end where id=b.id;
 update public.tournaments set updated_at=clock_timestamp() where id=t.id;
 return code;
end $$;
create function public.add_player(event_id uuid,roster_id uuid,player jsonb) returns text language sql security invoker set search_path='' as $$select private.add_player(event_id,roster_id,player)$$;
revoke all on function private.my_rosters(),public.my_rosters(),private.add_player(uuid,uuid,jsonb),public.add_player(uuid,uuid,jsonb) from public,anon;
grant execute on function private.my_rosters(),public.my_rosters(),private.add_player(uuid,uuid,jsonb),public.add_player(uuid,uuid,jsonb) to authenticated;

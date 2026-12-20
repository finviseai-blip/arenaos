-- A replacement captain need not have an account. Never grant roster access by unverified email.
alter table public.teams alter column captain_user_id drop not null;
create function private.remove_player(event_id uuid, member_id uuid, successor uuid, version_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare t public.tournaments; p public.team_players; replacement public.team_players; remaining int; state text;
begin
 select * into t from public.tournaments where id=event_id and host_user_id=auth.uid() for update;
 if not found then raise exception 'Host access required'; end if;
 if t.updated_at is distinct from version_at then raise exception 'Roster changed. Refresh to continue.'; end if;
 select * into p from public.team_players where id=member_id and tournament_id=t.id for update;
 if not found then raise exception 'Player no longer registered'; end if;
 select count(*) into remaining from public.team_players where team_id=p.team_id and id<>p.id;
 if p.is_captain and remaining>0 then
  select * into replacement from public.team_players where id=successor and team_id=p.team_id and id<>p.id for update;
  if not found then raise exception 'Choose a new captain from the same team'; end if;
 elsif successor is not null then raise exception 'Unexpected captain change';
 end if;
 delete from public.team_players where id=p.id;
 if remaining=0 then
  delete from public.teams where id=p.team_id;
  update public.tournaments set registered=registered-1 where id=t.id;
  return 'Team removed. One slot released.';
 end if;
 if p.is_captain then
  update public.team_players set is_captain=true where id=replacement.id;
  update public.teams set captain_name=replacement.full_name,captain_email=replacement.email,
   captain_phone=replacement.phone,captain_user_id=null where id=p.team_id;
 end if;
 state:=case when remaining<t.min_players then 'Incomplete' else 'Confirmed' end;
 update public.teams set registration_status=state where id=p.team_id;
 update public.tournaments set updated_at=clock_timestamp() where id=t.id;
 return 'Player removed. Team status: '||state;
end $$;
create function public.remove_player(event_id uuid, member_id uuid, successor uuid, version_at timestamptz)
returns text language sql security invoker set search_path='' as $$select private.remove_player(event_id,member_id,successor,version_at)$$;
revoke all on function private.remove_player(uuid,uuid,uuid,timestamptz),public.remove_player(uuid,uuid,uuid,timestamptz) from public,anon;
grant execute on function private.remove_player(uuid,uuid,uuid,timestamptz),public.remove_player(uuid,uuid,uuid,timestamptz) to authenticated;

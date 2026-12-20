create index player_email_lookup on public.team_players(lower(trim(email)));
create function private.my_entries() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(t.id,p.player_id),'{}'::jsonb)
 from public.team_players p join public.tournaments t on t.id=p.tournament_id
 join auth.users u on u.id=auth.uid()
 where u.email_confirmed_at is not null and lower(trim(p.email))=lower(u.email)
 and t.status='published'
$$;
create function public.my_entries() returns jsonb language sql stable security invoker set search_path='' as $$select private.my_entries()$$;
revoke all on function private.my_entries(),public.my_entries() from public,anon;
grant execute on function private.my_entries(),public.my_entries() to authenticated;

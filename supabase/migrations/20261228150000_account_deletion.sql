-- Authenticated by a fresh password check in arena-delete. Never callable by app users.
create table private.account_deletion_requests(
 user_id uuid primary key references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now()
);
alter table private.account_deletion_requests enable row level security;
revoke all on private.account_deletion_requests from public,anon,authenticated;
create function public.arena_request_deletion(subject uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 insert into private.account_deletion_requests(user_id) values(subject) on conflict do nothing;
 return not (
  exists(select from storage.objects where owner_id=subject::text or split_part(name,'/',1)=subject::text)
  or exists(select from public.trials where host_id=subject)
  or exists(select from public.trial_applications where player_id=subject)
  or exists(select from public.trial_templates where host_id=subject)
  or exists(select from public.team_players where linked_user_id=subject)
  or exists(select from public.teams where captain_user_id=subject or registered_by=subject)
  or exists(select from public.tournaments where host_user_id=subject)
  or exists(select from public.selection_letters where recipient=subject)
  or exists(select from public.selection_batches where host_id=subject)
  or exists(select from academy.schools where owner=subject)
  or exists(select from academy.requests where player=subject)
 );
end $$;
revoke all on function public.arena_request_deletion(uuid) from public,anon,authenticated;
grant execute on function public.arena_request_deletion(uuid) to service_role;
-- Prevent races with creation of a trial between preflight and Auth deletion.
create function private.guard_host_deletion() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.trials where host_id=old.id) then
   raise exception 'Resolve hosted trials before deleting the account';
 end if;
 return old;
end $$;
revoke all on function private.guard_host_deletion() from public,anon,authenticated;
create trigger preserve_shared_trials before delete on public.profiles for each row execute function private.guard_host_deletion();

create table private.family_access (
 uid uuid primary key references auth.users(id) on delete cascade,
 token_hash bytea, expires timestamptz, approved_at timestamptz, pin_hash text,
 unlocked_session uuid, until_at timestamptz, failed int not null default 0, retry_at timestamptz
);
alter table private.family_access enable row level security;
revoke all on private.family_access from public,authenticated,anon;
-- Only a database operator can issue a code, after checking adult identity and parental authority.
create function private.issue_family_code(member uuid) returns text language plpgsql set search_path='' as $$
declare code text:=encode(extensions.gen_random_bytes(12),'hex');
begin
 update private.family_access set token_hash=extensions.digest(code,'sha256'),expires=now()+interval '30 minutes',
 pin_hash=null,unlocked_session=null,until_at=null,failed=0,retry_at=null,approved_at=null where uid=member;
 if not found then raise exception 'No guardian request for this account'; end if;
 return code;
end $$;
revoke all on function private.issue_family_code(uuid) from public,anon,authenticated,service_role;
create function private.family_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from private.family_access where uid=auth.uid()
 and (until_at is null or until_at<=now() or unlocked_session::text is distinct from auth.jwt()->>'session_id'
 or unlocked_session is null))
$$;
revoke all on function private.family_allowed() from public,anon;
grant execute on function private.family_allowed() to authenticated;
create function private.family_control(action text, secret text, activation text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid; f private.family_access; ok boolean;
begin
 if u is null or sid is null then raise exception 'Please sign in again.'; end if;
 if action='enrol' then
  update private.safety_members set protected=true where uid=u;
  if not found then raise exception 'Please accept community standards first.'; end if;
  insert into private.family_access(uid) values(u) on conflict do nothing;
 end if;
 select * into f from private.family_access where uid=u for update;
 if not found then return '{"managed":false}'; end if;
 if action='lock' then
  update private.family_access set until_at=null,unlocked_session=null where uid=u;
 elsif action='unlock' then
  if f.retry_at>now() then raise exception 'Too many attempts. Wait 15 minutes.'; end if;
  if secret is null or secret !~ '^[0-9]{6,12}$' then raise exception 'Enter a 6–12 digit guardian PIN.'; end if;
  if f.pin_hash is null then
   ok:=f.expires>now() and f.token_hash=extensions.digest(lower(trim(activation)),'sha256');
  else
   ok:=f.pin_hash=extensions.crypt(secret,f.pin_hash);
  end if;
  if not coalesce(ok,false) then
   update private.family_access set failed=(failed+1)%5,retry_at=case when failed>=4 then now()+interval '15 minutes' end where uid=u;
   return '{"error":"Incorrect PIN or invalid or expired activation code."}';
  end if;
  update private.family_access set token_hash=null,expires=null,approved_at=coalesce(approved_at,now()),
   pin_hash=coalesce(pin_hash,extensions.crypt(secret,extensions.gen_salt('bf',11))),
   failed=0,retry_at=null,unlocked_session=sid,until_at=now()+interval '30 minutes' where uid=u;
 end if;
 return (select jsonb_build_object('managed',true,'verified',approved_at is not null,'allowed',coalesce(unlocked_session=sid and until_at>now(),false),'until',until_at) from private.family_access where uid=u);
end $$;
create function public.family_control(action text,secret text default '',activation text default '') returns jsonb language sql security invoker set search_path='' as $$select private.family_control(action,secret,activation)$$;
revoke all on function private.family_control(text,text,text),public.family_control(text,text,text) from public,anon;
grant execute on function private.family_control(text,text,text),public.family_control(text,text,text) to authenticated;
create function private.family_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not private.family_allowed() then raise exception 'Guardian approval required. Refresh to unlock sharing.'; end if;
 return new;
end $$;
revoke all on function private.family_guard() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['public.tournaments','public.teams','public.team_players','public.selection_letters','public.selection_batches','public.trials','public.trial_applications','public.trial_templates','academy.schools','academy.branches','academy.requests','academy.payments','academy.reports','academy.posts','academy.leaves','academy.media','academy.members','academy.results','academy.attendance','academy.holidays','academy.slots','academy.assignments'] loop
 execute format('create trigger family_guard before insert or update on %s for each row execute function private.family_guard()',t);
 end loop;
end $$;
create trigger family_guard before update on public.profiles for each row execute function private.family_guard();
create policy family_upload on storage.objects as restrictive for insert to authenticated with check ((select private.family_allowed()));
create policy family_replace on storage.objects as restrictive for update to authenticated using ((select private.family_allowed()));
-- Atomically attach protection when the account is created or legacy consent is recorded.
create function private.family_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.family_access(uid) select new.id from auth.users where id=new.id and raw_app_meta_data->>'protected'='true' on conflict do nothing;
 return new;
end $$;
revoke all on function private.family_signup() from public,anon,authenticated;
create trigger family_signup after insert on public.profiles for each row execute function private.family_signup();
insert into private.family_access(uid) select id from auth.users where raw_app_meta_data->>'protected'='true' on conflict do nothing;
alter table private.safety_members add column family_checked boolean not null default true;
update private.safety_members set family_checked=false where protected and not exists(select from private.family_access f where f.uid=safety_members.uid);
do $$
declare src text:=pg_get_functiondef('private.safety(text,jsonb)'::regprocedure);
begin
 if position('or excluded.protected;' in src)=0 then raise exception 'Unexpected safety version'; end if;
 src:=replace(src,'where uid=u and accepted is not null','where uid=u and accepted is not null and family_checked');
 execute replace(src,'or excluded.protected;', 'or excluded.protected,family_checked=true;
 if p->>''account''=''guardian'' then insert into private.family_access(uid) values(u) on conflict do nothing; end if;');
end $$;

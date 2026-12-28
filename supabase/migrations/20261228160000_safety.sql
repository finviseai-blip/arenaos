create table private.safety_members(
 uid uuid primary key references public.profiles on delete cascade,
 accepted timestamptz, protected boolean not null default false, suspended boolean not null default false
);
create table private.safety_filters(
 uid uuid references public.profiles on delete cascade, kind text not null, item uuid not null,
 label text not null, primary key(uid,kind,item)
);
create table private.safety_reports(
 id bigint generated always as identity primary key, reporter uuid references public.profiles on delete set null,
 subject uuid references public.profiles on delete set null, kind text not null,item uuid not null,
 category text not null, note text not null, submitted timestamptz not null default now(),
 outcome text, reviewed timestamptz
);
create unique index one_pending_report on private.safety_reports(reporter,kind,item) where reviewed is null;
create index pending_safety on private.safety_reports(submitted) where reviewed is null;
create table private.safety_removed(kind text,item uuid,primary key(kind,item));
alter table private.safety_members enable row level security;
alter table private.safety_filters enable row level security;
alter table private.safety_reports enable row level security;
alter table private.safety_removed enable row level security;
revoke all on private.safety_members,private.safety_filters,private.safety_reports,private.safety_removed from public,anon,authenticated;

create function private.safety_visible(actor uuid,k text,ref uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select actor=auth.uid() or (
 not exists(select from private.safety_members where uid=actor and suspended)
 and not exists(select from private.safety_removed where kind=k and item=ref)
 and not exists(select from private.safety_filters where
 (uid=auth.uid() and ((kind='member' and item=actor) or (kind=k and item=ref)))
 or (uid=actor and kind='member' and item=auth.uid())))
$$;
revoke all on function private.safety_visible(uuid,text,uuid) from public,anon;
grant execute on function private.safety_visible(uuid,text,uuid) to authenticated;
create policy safe_tournaments on public.tournaments as restrictive for select to authenticated using(private.safety_visible(host_user_id,'tournament',id));
create policy safe_trials on public.trials as restrictive for select to authenticated using(private.safety_visible(host_id,'trial',id));
create policy safe_inbox on public.selection_letters as restrictive for select to authenticated using(private.safety_visible(host_id,'letter',id));
create policy safe_batches on public.selection_batches as restrictive for select to authenticated using(private.safety_visible(host_id,'member',host_id));

create function private.safety(op text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text:=p->>'kind'; ref uuid:=(p->>'id')::uuid; actor uuid; title text; cat text:=p->>'category'; msg text:=trim(coalesce(p->>'note','')); ticket bigint;
begin
 if u is null or not exists(select from public.profiles where id=u) then raise exception 'Sign in again.';end if;
 if op='consent' then return jsonb_build_object('accepted',exists(select from private.safety_members where uid=u and accepted is not null)); end if;
 if op='accept' and p->>'version'='safety-1' and p->>'account' in ('personal','guardian') then
  insert into private.safety_members(uid,accepted,protected) values(u,now(),p->>'account'='guardian')
  on conflict(uid) do update set accepted=coalesce(private.safety_members.accepted,now()),protected=private.safety_members.protected or excluded.protected;
 elsif op='protect' then
  update private.safety_members set protected=true where uid=u;
 elsif op='restore' then
  delete from private.safety_filters where uid=u and kind=k and item=ref;
 elsif op in ('report','block','hide') then
  case k
   when 'member' then select id,full_name into actor,title from public.profiles where id=ref;
   when 'trial' then select t.host_id,t.title into actor,title from public.trials t where t.id=ref;
   when 'tournament' then select host_user_id,tournament_name into actor,title from public.tournaments where id=ref and status='published';
   when 'academy' then select owner,name into actor,title from academy.schools where id=ref;
   when 'letter' then select l.host_id,b.tournament into actor,title from public.selection_letters l join public.selection_batches b on b.id=l.batch_id where l.id=ref and l.recipient=u;
   when 'post' then select a.owner,'Academy announcement' into actor,title from academy.posts a where a.id=ref and exists(select from academy.alerts where recipient=u and category='Announcement' and dedupe=ref::text);
   else raise exception 'Invalid report type.';
  end case;
  if actor is null or actor=u then raise exception 'Choose another member or an available listing.';end if;
  if op='report' then
   if p->>'target'='member' then k:='member';ref:=actor;end if;
   if cat is null or cat not in ('Child safety','Harassment or threats','Sexual or violent content','Hate or discrimination','Fraud or impersonation','Privacy violation','Spam or other') or length(msg)>1000 then raise exception 'Check the report details.';end if;
   if (select count(*) from private.safety_reports where reporter=u and submitted>now()-interval '1 hour')>=20 then raise exception 'Too many reports. Please contact support.';end if;
   insert into private.safety_reports(reporter,subject,kind,item,category,note) values(u,actor,k,ref,cat,msg) on conflict do nothing returning id into ticket;
   return jsonb_build_object('message',case when ticket is null then 'Already reported. Review pending.' else 'Report #'||ticket||' sent for review.' end);
  end if;
  if op='block' or k='member' then
   k:='member';ref:=actor;select full_name into title from public.profiles where id=actor;
  end if;
  insert into private.safety_filters values(u,k,ref,left(title,100)) on conflict do nothing;
 elsif op is distinct from 'state' then raise exception 'Invalid action.';
 end if;
 return jsonb_build_object('accepted',exists(select from private.safety_members where uid=u and accepted is not null),
 'protected',exists(select from private.safety_members where uid=u and protected),
 'filters',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'id',item,'label',label)) from private.safety_filters where uid=u),'[]'),
 'reports',coalesce((select jsonb_agg(t) from (select id,kind,category,submitted,coalesce(outcome,'Pending') status from private.safety_reports where reporter=u order by id desc limit 50)t),'[]'));
end $$;
create function public.safety(op text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.safety(op,p)$$;
revoke all on function public.safety(text,jsonb),private.safety(text,jsonb) from public,anon;
grant execute on function public.safety(text,jsonb),private.safety(text,jsonb) to authenticated;

create function private.review_safety(ticket bigint,decision text) returns void language plpgsql security definer set search_path='' as $$
declare r private.safety_reports;
begin
 select * into strict r from private.safety_reports where id=ticket and reviewed is null for update;
 if decision='Content removed' and r.kind<>'member' then
  insert into private.safety_removed values(r.kind,r.item) on conflict do nothing;
 elsif decision='Member restricted' then
  insert into private.safety_members(uid,suspended) values(r.subject,true) on conflict(uid) do update set suspended=true;
 elsif decision is distinct from 'No violation found' then raise exception 'Invalid decision.';end if;
 update private.safety_reports set reviewed=now(),outcome=decision where id=ticket;
end $$;
revoke all on function private.review_safety(bigint,text) from public,anon,authenticated,service_role;

create function private.safety_can_talk(a uuid,b uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from private.safety_filters where kind='member' and ((uid=a and item=b) or (uid=b and item=a)))
 and not exists(select from private.safety_members where uid in(a,b) and suspended)
$$;
revoke all on function private.safety_can_talk(uuid,uuid) from public,anon,authenticated;
create function private.safety_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); other uuid;
begin
 if u is null then return new;end if;
 if not exists(select from private.safety_members where uid=u and accepted is not null) then raise exception 'Open the dashboard to accept the Community Standards.';end if;
 if exists(select from private.safety_members where uid=u and suspended) then raise exception 'Publishing restricted. Contact support to appeal.';end if;
 if tg_table_name='selection_letters' then
  other:=case when u=new.host_id then new.recipient else new.host_id end;
  if u=new.host_id and tg_op='INSERT' and exists(select from private.safety_members where uid=other and protected)
    and not exists(select from public.trials t join public.trial_applications a on a.trial_id=t.id where a.player_id=other and t.host_id=u and a.status='Accepted') then
   raise exception 'Recipient unavailable for direct selection.';end if;
 elsif tg_table_name='trial_applications' then
  select host_id into other from public.trials where id=new.trial_id;
  if not private.safety_visible(other,'trial',new.trial_id) then raise exception 'Trial unavailable.';end if;
 elsif tg_table_name='teams' then
  select host_user_id into other from public.tournaments where id=new.tournament_id;
  if not private.safety_visible(other,'tournament',new.tournament_id) then raise exception 'Tournament unavailable.';end if;
 end if;
 if other is not null and not private.safety_can_talk(u,other) then raise exception 'Interaction unavailable.';end if;
 return new;
end $$;
revoke all on function private.safety_guard() from public,anon,authenticated;
create trigger guard_letters before insert or update of player,recipient,contact_email,mobile on public.selection_letters for each row execute function private.safety_guard();
create trigger guard_teams before insert on public.teams for each row execute function private.safety_guard();
create trigger guard_applications before insert on public.trial_applications for each row execute function private.safety_guard();
create trigger guard_trials before insert or update of title,details,venue on public.trials for each row execute function private.safety_guard();
create trigger guard_events before insert or update of tournament_name,description,status on public.tournaments for each row execute function private.safety_guard();
create trigger guard_batches before insert or update on public.selection_batches for each row execute function private.safety_guard();
create trigger guard_profile before update of full_name,profile_picture on public.profiles for each row execute function private.safety_guard();

create function private.safe_alert(c text,d text) returns boolean language sql stable security definer set search_path='' as $$
 select c<>'Announcement' or exists(select from academy.posts where id::text=d and private.safety_visible(owner,'post',id))
$$;
revoke all on function private.safe_alert(text,text) from public,anon,authenticated;
-- Preserve the existing academy RPC and directory definitions, fail closed on version drift.
do $patch$
declare src text; pat text;
begin
 src:=pg_get_functiondef('private.selection_directory(text,uuid)'::regprocedure);
 pat:='where auth.uid() is not null and length(trim(term))';
 if strpos(src,pat)=0 then raise exception 'Unexpected directory version';end if;
 execute replace(src,pat,'where private.safety_visible(id,''member'',id) and not exists(select from private.safety_members sm where sm.uid=public.profiles.id and sm.protected) and auth.uid() is not null and length(trim(term))');
 src:=pg_get_functiondef('academy.snapshot()'::regprocedure);
 pat:='where a.owner=u or kind=''Player''';
 if strpos(src,pat)=0 or strpos(src,'from alerts t where recipient=u')=0 then raise exception 'Unexpected academy snapshot';end if;
 src:=replace(src,pat,'where a.owner=u or (kind=''Player'' and (private.safety_visible(a.owner,''academy'',a.id) or exists(select from requests rr join branches bb on rr.branch=bb.id where bb.school=a.id and rr.player=u)))');
 src:=replace(src,'from alerts t where recipient=u','from alerts t where recipient=u and private.safe_alert(t.category,t.dedupe)');
 execute replace(src,'to_jsonb(s)-''owner''','(to_jsonb(s)-''owner'')||jsonb_build_object(''restricted'',not private.safety_visible(s.owner,''academy'',s.id))');
 src:=pg_get_functiondef('private.academy_action(text,jsonb)'::regprocedure);
 pat:='if v_coach then';
 if strpos(src,pat)=0 or strpos(src,'where recipient=v_u and not seen')=0 then raise exception 'Unexpected academy action';end if;
 src:=replace(src,'where recipient=v_u and not seen','where recipient=v_u and not seen and private.safe_alert(category,dedupe)');
 src:=replace(src,'select role into v_role from roles where uid=v_u;', $s$
 if op in ('save','post','join','report','review','remarks','leave','holiday') and not exists(select from private.safety_members where uid=v_u and accepted is not null) then raise exception 'Open the dashboard to accept the Community Standards.';end if;
 if op not in ('state','read','unread','cancel') and exists(select from private.safety_members where uid=v_u and suspended) then raise exception 'Account restricted. Contact support.';end if;
 select role into v_role from roles where uid=v_u;$s$);
 src:=replace(src,'if op=''join'' and not v_coach and v_m is null then',$s$
 if op='join' and not private.safety_visible(v_owner,'academy',(select school from branches where id=v_b)) then raise exception 'Academy unavailable.';end if;
 if op in ('remarks','report','review','propose','leave','join') and not private.safety_can_talk(coalesce(v_r.player,v_u),v_owner) then raise exception 'Interaction unavailable.';end if;
 if op='join' and not v_coach and v_m is null then$s$);
 if strpos(src,'Academy unavailable.')=0 then raise exception 'Unexpected join version';end if;
 execute src;
end $patch$;

-- Bootstrap protected accounts from server-controlled signup metadata only.
create function private.safety_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.safety_members(uid,accepted,protected)
 select id,now(),coalesce(raw_app_meta_data->>'protected'='true',false)
 from auth.users where id=new.id and raw_app_meta_data->>'standards'='safety-1'
 on conflict do nothing;
 return new;
end $$;
revoke all on function private.safety_signup() from public,anon,authenticated;
create trigger safety_signup after insert on public.profiles for each row execute function private.safety_signup();

create function private.clear_safety_filters() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.safety_filters where kind='member' and item=old.id;
 return old;
end $$;
revoke all on function private.clear_safety_filters() from public,anon,authenticated;
create trigger clear_safety_filters after delete on public.profiles for each row execute function private.clear_safety_filters();

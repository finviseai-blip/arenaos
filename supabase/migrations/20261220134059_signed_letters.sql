alter table public.selection_batches add column signature text,add column stamp text;
alter table public.selection_letters add column ever_accepted boolean not null default false;
update public.selection_letters set ever_accepted=true where status='Accepted';
drop policy view_selection_logo on storage.objects;
drop policy remove_selection_logo on storage.objects;
create policy view_selection_logo on storage.objects for select to authenticated using(bucket_id='selection-logos' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select from public.selection_batches b where objects.name in (b.logo,b.signature,b.stamp))));
create policy remove_selection_logo on storage.objects for delete to authenticated using(bucket_id='selection-logos' and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select from public.selection_batches b where objects.name in (b.logo,b.signature,b.stamp)));
drop function public.correct_letter_contact(uuid,int,text,text);
drop function private.correct_letter_contact(uuid,int,text,text);
drop function public.answer_selection(uuid,int,text);
drop function private.answer_selection(uuid,int,text);
create or replace function private.selection_search(term text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(h),'[]'::jsonb) from (
 select id,full_name from public.profiles where auth.uid() is not null and length(trim(term)) between 2 and 254
 and (strpos(lower(full_name),lower(trim(term)))>0 or lower(email)=lower(trim(term)) or starts_with(id::text,lower(trim(term))))
 order by (lower(email)=lower(trim(term))) desc,full_name,id limit 25) h
$$;
create or replace function private.send_selection(group_id uuid, expected int, fixed jsonb, members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); oldrow public.selection_batches; updated public.selection_batches; changed boolean:=false; item jsonb;
begin
 if uid is null or expected is null or group_id is null or coalesce(jsonb_array_length(members),0) not between 1 and 150 then raise exception 'Choose 1 to 150 members.'; end if;
 if (select count(distinct (v->>'recipient')::uuid) from jsonb_array_elements(members) v)<>jsonb_array_length(members) then raise exception 'Choose each member only once.'; end if;
 if (fixed->>'deadline')::date < (now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose an acceptance deadline today or later.'; end if;
 if not exists(select from storage.objects where bucket_id='selection-logos' and name=fixed->>'logo' and starts_with(name,uid::text||'/')) then raise exception 'Upload your federation logo.'; end if;
 if (select count(*) from storage.objects where bucket_id='selection-logos' and name in (fixed->>'signature',fixed->>'stamp') and starts_with(name,uid::text||'/'))<>2 then raise exception 'Upload a signature and stamp.'; end if;
 perform pg_advisory_xact_lock(hashtext(uid::text));
 if expected=0 then
  if (select count(*) from public.selection_batches where host_id=uid and created_at>now()-interval '1 hour')>=20 then raise exception 'Hourly letter limit reached.'; end if;
  insert into public.selection_batches(id,host_id,federation,address,phone,email,logo,signature,stamp,reference,issued,deadline,tournament,team)
  values(group_id,uid,fixed->>'federation',fixed->>'address',fixed->>'phone',fixed->>'email',fixed->>'logo',fixed->>'signature',fixed->>'stamp',fixed->>'reference',(fixed->>'issued')::date,(fixed->>'deadline')::date,fixed->>'tournament',fixed->>'team');
 else
  select * into oldrow from public.selection_batches where id=group_id and host_id=uid for update;
  if not found or oldrow.revision<>expected then raise exception 'Only the host can edit the latest version. Reload to continue.'; end if;
  if exists(select from public.selection_letters l where batch_id=group_id and not exists(select from jsonb_array_elements(members) m where (m->>'recipient')::uuid=l.recipient)) then raise exception 'Sent letters cannot be reassigned or removed.'; end if;
  update public.selection_batches set federation=fixed->>'federation',address=fixed->>'address',phone=fixed->>'phone',email=fixed->>'email',
  logo=fixed->>'logo',signature=fixed->>'signature',stamp=fixed->>'stamp',reference=fixed->>'reference',issued=(fixed->>'issued')::date,deadline=(fixed->>'deadline')::date,
  tournament=fixed->>'tournament',team=fixed->>'team',revision=revision+1,updated_at=clock_timestamp()
  where id=group_id returning * into updated;
  changed:=(to_jsonb(oldrow)-'revision'-'updated_at') is distinct from (to_jsonb(updated)-'revision'-'updated_at');
 end if;
 for item in select value from jsonb_array_elements(members) loop
  insert into public.selection_letters as l(batch_id,host_id,recipient,player,contact_email,mobile,fee)
  values(group_id,uid,(item->>'recipient')::uuid,item->>'player','','',(item->>'fee')::numeric)
  on conflict(batch_id,recipient) do update set player=excluded.player,contact_email='',mobile='',fee=excluded.fee,
  status='Pending',version=l.version+1,sent_at=clock_timestamp(),responded_at=null
  where changed or (l.player,l.fee) is distinct from (excluded.player,excluded.fee);
 end loop;
 return group_id;
end $$;

create function private.answer_selection(letter_id uuid, expected int, decision text,mail text,mobile text) returns text language plpgsql security definer set search_path='' as $$
declare due date;
begin
 if decision is null or decision not in ('Accepted','Rejected') then raise exception 'Invalid decision.'; end if;
 select b.deadline into due from public.selection_batches b join public.selection_letters l on b.id=l.batch_id where l.id=letter_id and l.recipient=auth.uid() for share of b;
 if not found then raise exception 'Letter unavailable.'; end if;
 if due<(clock_timestamp() at time zone 'Asia/Kolkata')::date then raise exception 'The acceptance deadline has passed.'; end if;
 if decision='Accepted' and (mail is null or mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or mobile is null or mobile !~ '^[+]?[0-9]{7,15}$') then raise exception 'Enter a valid email and phone number.'; end if;
 update public.selection_letters set status=decision,ever_accepted=ever_accepted or decision='Accepted',
 contact_email=case when decision='Accepted' then mail else '' end,
 mobile=case when decision='Accepted' then $5 else '' end,responded_at=clock_timestamp() where id=letter_id and recipient=auth.uid() and status='Pending' and version=expected;
 if not found then raise exception 'This letter changed or was already answered. Reload to check.'; end if;
 return decision;
end $$;
create function public.answer_selection(letter_id uuid,expected int,decision text,mail text,mobile text) returns text language sql security invoker set search_path='' as $$select private.answer_selection(letter_id,expected,decision,mail,mobile)$$;

create function private.withdraw_selection(letter_id uuid, expected int, whole boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 select b.id into target from public.selection_batches b join public.selection_letters l on l.batch_id=b.id
 where b.host_id=auth.uid() and l.id=letter_id and b.revision=expected for update of b;
 if not found then raise exception 'List changed or unavailable. Refresh and try again.'; end if;
 perform 1 from public.selection_letters where batch_id=target for update;
 if exists(select from public.selection_letters where batch_id=target and (whole or id=letter_id) and (ever_accepted or status='Accepted')) then raise exception 'Accepted letters cannot be removed.'; end if;
 delete from public.selection_letters where batch_id=target and (whole or id=letter_id);
 if not exists(select from public.selection_letters where batch_id=target) then
  delete from public.selection_batches where id=target;
  return true;
 end if;
 update public.selection_batches set revision=revision+1,updated_at=clock_timestamp() where id=target;
 return false;
end $$;
create function public.withdraw_selection(letter_id uuid,expected int,whole boolean) returns boolean language sql security invoker set search_path='' as $$select private.withdraw_selection(letter_id,expected,whole)$$;
revoke all on function private.answer_selection(uuid,int,text,text,text),private.withdraw_selection(uuid,int,boolean) from public,anon;
grant execute on function private.answer_selection(uuid,int,text,text,text),private.withdraw_selection(uuid,int,boolean) to authenticated;
revoke all on function public.answer_selection(uuid,int,text,text,text),public.withdraw_selection(uuid,int,boolean) from public,anon;
grant execute on function public.answer_selection(uuid,int,text,text,text),public.withdraw_selection(uuid,int,boolean) to authenticated;

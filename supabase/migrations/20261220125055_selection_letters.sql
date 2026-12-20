alter table public.profiles add column share_selection_contact boolean not null default false;
grant update(share_selection_contact) on public.profiles to authenticated;

create table public.selection_batches(
 id uuid primary key, host_id uuid not null references public.profiles(id),
 federation text not null check(length(trim(federation)) between 1 and 100),
 address text not null check(length(trim(address)) between 1 and 180),
 phone text not null check(phone ~ '^[+0-9 ()-]{7,24}$'),
 email text not null check(length(email)<=160 and email ~ '^[^ @]+@[^ @]+[.][^ @]+$'),
 logo text not null check(logo like host_id::text||'/%' and logo ~ '^[a-f0-9-]+/[a-f0-9-]+[.]webp$'),
 reference text not null check(length(trim(reference)) between 1 and 60),
 issued date not null, deadline date not null check(deadline>=issued),
 tournament text not null check(length(trim(tournament)) between 1 and 120),
 team text not null check(length(trim(team)) between 1 and 100),
 revision int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,host_id)
);
create index selection_host on public.selection_batches(host_id,updated_at desc);
create table public.selection_letters(
 id uuid primary key default gen_random_uuid(),batch_id uuid not null,host_id uuid not null,
 foreign key(batch_id,host_id) references public.selection_batches(id,host_id),
 recipient uuid not null references public.profiles(id), unique(batch_id,recipient),
 player text not null check(length(trim(player)) between 1 and 100),
 contact_email text not null default '' check(length(contact_email)<=254 and (contact_email='' or contact_email ~ '^[^ @]+@[^ @]+[.][^ @]+$')),
 mobile text not null default '' check(mobile='' or mobile ~ '^[+0-9 ()-]{7,24}$'),
 fee numeric(12,2) not null check(fee>=0 and fee<10000000000),
 status text not null default 'Pending' check(status in ('Pending','Accepted','Rejected')),
 version int not null default 1, sent_at timestamptz not null default now(),responded_at timestamptz
);
create index selection_recipient on public.selection_letters(recipient,sent_at desc);
create index selection_sender on public.selection_letters(host_id);
alter table public.selection_batches enable row level security;
alter table public.selection_letters enable row level security;
revoke all on public.selection_batches,public.selection_letters from public,anon,authenticated;
grant select on public.selection_batches,public.selection_letters to authenticated;
create policy see_letters on public.selection_letters for select to authenticated using(host_id=(select auth.uid()) or recipient=(select auth.uid()));
create policy see_batches on public.selection_batches for select to authenticated using(host_id=(select auth.uid()) or exists(select from public.selection_letters l where l.batch_id=selection_batches.id and l.recipient=(select auth.uid())));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('selection-logos','selection-logos',false,1048576,array['image/webp']);
create policy upload_selection_logo on storage.objects for insert to authenticated with check(bucket_id='selection-logos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy view_selection_logo on storage.objects for select to authenticated using(bucket_id='selection-logos' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select from public.selection_batches b where b.logo=objects.name)));
create policy remove_selection_logo on storage.objects for delete to authenticated using(bucket_id='selection-logos' and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select from public.selection_batches b where b.logo=objects.name));

create function private.selection_search(term text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(h),'[]'::jsonb) from (
 select id,full_name,case when share_selection_contact or id=auth.uid() or lower(email)=lower(trim(term)) then email end email,
 case when share_selection_contact or id=auth.uid() then phone end phone
 from public.profiles where auth.uid() is not null and length(trim(term)) between 2 and 254
 and (strpos(lower(full_name),lower(trim(term)))>0 or lower(email)=lower(trim(term)) or
 (share_selection_contact and strpos(lower(email),lower(trim(term)))>0) or starts_with(id::text,lower(trim(term))))
 order by (lower(email)=lower(trim(term))) desc,full_name,id limit 25) h
$$;
create function public.selection_search(term text) returns jsonb language sql stable security invoker set search_path='' as $$select private.selection_search(term)$$;

create function private.send_selection(group_id uuid, expected int, fixed jsonb, members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); oldrow public.selection_batches; updated public.selection_batches; changed boolean:=false; item jsonb;
begin
 if uid is null or expected is null or group_id is null or coalesce(jsonb_array_length(members),0) not between 1 and 150 then raise exception 'Choose 1 to 150 members.'; end if;
 if (select count(distinct (v->>'recipient')::uuid) from jsonb_array_elements(members) v)<>jsonb_array_length(members) then raise exception 'Choose each member only once.'; end if;
 if (fixed->>'deadline')::date < (now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose an acceptance deadline today or later.'; end if;
 if not exists(select from storage.objects where bucket_id='selection-logos' and name=fixed->>'logo' and starts_with(name,uid::text||'/')) then raise exception 'Upload your federation logo.'; end if;
 perform pg_advisory_xact_lock(hashtext(uid::text));
 if expected=0 then
  if (select count(*) from public.selection_batches where host_id=uid and created_at>now()-interval '1 hour')>=20 then raise exception 'Hourly letter limit reached.'; end if;
  insert into public.selection_batches(id,host_id,federation,address,phone,email,logo,reference,issued,deadline,tournament,team)
  values(group_id,uid,fixed->>'federation',fixed->>'address',fixed->>'phone',fixed->>'email',fixed->>'logo',fixed->>'reference',(fixed->>'issued')::date,(fixed->>'deadline')::date,fixed->>'tournament',fixed->>'team');
 else
  select * into oldrow from public.selection_batches where id=group_id and host_id=uid for update;
  if not found or oldrow.revision<>expected then raise exception 'Only the host can edit the latest version. Reload to continue.'; end if;
  if exists(select from public.selection_letters l where batch_id=group_id and not exists(select from jsonb_array_elements(members) m where (m->>'recipient')::uuid=l.recipient)) then raise exception 'Sent letters cannot be reassigned or removed.'; end if;
  update public.selection_batches set federation=fixed->>'federation',address=fixed->>'address',phone=fixed->>'phone',email=fixed->>'email',
  logo=fixed->>'logo',reference=fixed->>'reference',issued=(fixed->>'issued')::date,deadline=(fixed->>'deadline')::date,
  tournament=fixed->>'tournament',team=fixed->>'team',revision=revision+1,updated_at=clock_timestamp()
  where id=group_id returning * into updated;
  changed:=(to_jsonb(oldrow)-'revision'-'updated_at') is distinct from (to_jsonb(updated)-'revision'-'updated_at');
 end if;
 for item in select value from jsonb_array_elements(members) loop
  insert into public.selection_letters as l(batch_id,host_id,recipient,player,contact_email,mobile,fee)
  values(group_id,uid,(item->>'recipient')::uuid,item->>'player',coalesce(item->>'contact_email',''),coalesce(item->>'mobile',''),(item->>'fee')::numeric)
  on conflict(batch_id,recipient) do update set player=excluded.player,contact_email=excluded.contact_email,mobile=excluded.mobile,fee=excluded.fee,
  status='Pending',version=l.version+1,sent_at=clock_timestamp(),responded_at=null
  where changed or (l.player,l.contact_email,l.mobile,l.fee) is distinct from (excluded.player,excluded.contact_email,excluded.mobile,excluded.fee);
 end loop;
 return group_id;
end $$;
create function public.send_selection(group_id uuid, expected int, fixed jsonb, members jsonb) returns uuid language sql security invoker set search_path='' as $$select private.send_selection(group_id,expected,fixed,members)$$;

create function private.answer_selection(letter_id uuid, expected int, decision text) returns text language plpgsql security definer set search_path='' as $$
declare due date;
begin
 if decision is null or decision not in ('Accepted','Rejected') then raise exception 'Invalid decision.'; end if;
 select b.deadline into due from public.selection_batches b join public.selection_letters l on b.id=l.batch_id where l.id=letter_id and l.recipient=auth.uid() for share of b;
 if not found then raise exception 'Letter unavailable.'; end if;
 if due<(clock_timestamp() at time zone 'Asia/Kolkata')::date then raise exception 'The acceptance deadline has passed.'; end if;
 update public.selection_letters set status=decision,responded_at=clock_timestamp() where id=letter_id and recipient=auth.uid() and status='Pending' and version=expected;
 if not found then raise exception 'This letter changed or was already answered. Reload to check.'; end if;
 return decision;
end $$;
create function public.answer_selection(letter_id uuid,expected int,decision text) returns text language sql security invoker set search_path='' as $$select private.answer_selection(letter_id,expected,decision)$$;
revoke all on function private.selection_search(text),private.send_selection(uuid,int,jsonb,jsonb),private.answer_selection(uuid,int,text) from public,anon;
grant execute on function private.selection_search(text),private.send_selection(uuid,int,jsonb,jsonb),private.answer_selection(uuid,int,text) to authenticated;
revoke all on function public.selection_search(text),public.send_selection(uuid,int,jsonb,jsonb),public.answer_selection(uuid,int,text) from public,anon;
grant execute on function public.selection_search(text),public.send_selection(uuid,int,jsonb,jsonb),public.answer_selection(uuid,int,text) to authenticated;

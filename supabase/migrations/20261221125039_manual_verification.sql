alter table public.selection_batches add column payment_qr text;
alter table public.selection_letters
 add column payer_name text check(length(trim(payer_name)) between 1 and 100),
 add column verified_at timestamptz,
 drop constraint selection_letters_status_check,
 add constraint selection_letters_status_check check(status in ('Pending','Verifying','Accepted','Rejected')),
 add constraint verification_details check(status<>'Verifying' or (fee>0 and payer_name is not null and contact_email<>'' and mobile<>''));
-- Retain historical settlements, retire new gateway checkout and the old acceptance path.
revoke insert on public.selection_payments from service_role;
revoke execute on function public.my_selection_fees(),private.my_selection_fees() from authenticated;
drop function public.answer_selection(uuid,int,text,text,text);
drop function private.answer_selection(uuid,int,text,text,text);
drop policy view_selection_logo on storage.objects;
drop policy remove_selection_logo on storage.objects;
create policy view_selection_logo on storage.objects for select to authenticated using(bucket_id='selection-logos' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select from public.selection_batches b where objects.name in (b.logo,b.signature,b.stamp,b.payment_qr))));
create policy remove_selection_logo on storage.objects for delete to authenticated using(bucket_id='selection-logos' and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select from public.selection_batches b where objects.name in (b.logo,b.signature,b.stamp,b.payment_qr)));
create or replace function private.send_selection(group_id uuid, expected int, fixed jsonb, members jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); oldrow public.selection_batches; updated public.selection_batches; changed boolean:=false; item jsonb;
begin
 if uid is null or expected is null or group_id is null or coalesce(jsonb_array_length(members),0) not between 1 and 150 then raise exception 'Choose 1 to 150 members.'; end if;
 if (select count(distinct (v->>'recipient')::uuid) from jsonb_array_elements(members) v)<>jsonb_array_length(members) then raise exception 'Choose each member only once.'; end if;
 if (fixed->>'deadline')::date < (now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose an acceptance deadline today or later.'; end if;
 if not exists(select from storage.objects where bucket_id='selection-logos' and name=fixed->>'logo' and starts_with(name,uid::text||'/')) then raise exception 'Upload your federation logo.'; end if;
 if (select count(*) from storage.objects where bucket_id='selection-logos' and name in (fixed->>'signature',fixed->>'stamp') and starts_with(name,uid::text||'/'))<>2 then raise exception 'Upload a signature and stamp.'; end if;
 if fixed->>'payment_qr' is not null and not exists(select from storage.objects where bucket_id='selection-logos' and name=fixed->>'payment_qr' and starts_with(name,uid::text||'/')) then raise exception 'Upload your own payment QR.'; end if;
 if fixed->>'payment_qr' is null and exists(select from jsonb_array_elements(members) x where (x->>'fee')::numeric>0) then raise exception 'Add a payment QR for paid letters.'; end if;
 perform pg_advisory_xact_lock(hashtext(uid::text));
 if expected=0 then
  if (select count(*) from public.selection_batches where host_id=uid and created_at>now()-interval '1 hour')>=20 then raise exception 'Hourly letter limit reached.'; end if;
  insert into public.selection_batches(id,host_id,federation,address,phone,email,logo,signature,stamp,payment_qr,reference,issued,deadline,tournament,team)
  values(group_id,uid,fixed->>'federation',fixed->>'address',fixed->>'phone',fixed->>'email',fixed->>'logo',fixed->>'signature',fixed->>'stamp',fixed->>'payment_qr',fixed->>'reference',(fixed->>'issued')::date,(fixed->>'deadline')::date,fixed->>'tournament',fixed->>'team');
 else
  select * into oldrow from public.selection_batches where id=group_id and host_id=uid for update;
  if not found or oldrow.revision<>expected then raise exception 'Only the host can edit the latest version. Reload to continue.'; end if;
  if exists(select from public.selection_letters l where batch_id=group_id and not exists(select from jsonb_array_elements(members) m where (m->>'recipient')::uuid=l.recipient)) then raise exception 'Sent letters cannot be reassigned or removed.'; end if;
  if exists(select from public.selection_letters l join jsonb_array_elements(members) x on l.recipient=(x->>'recipient')::uuid where l.batch_id=group_id and l.status in ('Verifying','Accepted') and l.fee<>(x->>'fee')::numeric) then raise exception 'Fees cannot change after submission or acceptance.'; end if;
  update public.selection_batches set federation=fixed->>'federation',address=fixed->>'address',phone=fixed->>'phone',email=fixed->>'email',
  logo=fixed->>'logo',signature=fixed->>'signature',stamp=fixed->>'stamp',payment_qr=fixed->>'payment_qr',reference=fixed->>'reference',issued=(fixed->>'issued')::date,deadline=(fixed->>'deadline')::date,
  tournament=fixed->>'tournament',team=fixed->>'team',revision=revision+1,updated_at=clock_timestamp()
  where id=group_id returning * into updated;
  changed:=(to_jsonb(oldrow)-'revision'-'updated_at') is distinct from (to_jsonb(updated)-'revision'-'updated_at');
 end if;
 for item in select value from jsonb_array_elements(members) loop
  insert into public.selection_letters as l(batch_id,host_id,recipient,player,contact_email,mobile,fee)
  values(group_id,uid,(item->>'recipient')::uuid,item->>'player','','',(item->>'fee')::numeric)
  on conflict(batch_id,recipient) do update set player=excluded.player,contact_email='',mobile='',fee=excluded.fee,
  status='Pending',version=l.version+1,sent_at=clock_timestamp(),responded_at=null
  where l.status not in ('Accepted','Verifying') and (changed or (l.player,l.fee) is distinct from (excluded.player,excluded.fee));
  update public.selection_letters set player=item->>'player',version=version+1 where batch_id=group_id and recipient=(item->>'recipient')::uuid and status in ('Accepted','Verifying') and (changed or player<>item->>'player');
 end loop;
 return group_id;
end $$;

create function private.answer_selection(letter_id uuid, expected int, decision text,mail text,mobile text,payer text) returns text language plpgsql security definer set search_path='' as $$
declare due date; amount numeric; qr text;
begin
 if decision is null or decision not in ('Accepted','Rejected') then raise exception 'Invalid decision.'; end if;
 select b.deadline,l.fee,b.payment_qr into due,amount,qr from public.selection_batches b join public.selection_letters l on b.id=l.batch_id where l.id=letter_id and l.recipient=auth.uid() for share of b;
 if not found then raise exception 'Letter unavailable.'; end if;
 if due<(clock_timestamp() at time zone 'Asia/Kolkata')::date then raise exception 'The acceptance deadline has passed.'; end if;
 if decision='Accepted' and (mail is null or mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or mobile is null or mobile !~ '^[+]?[0-9]{7,15}$') then raise exception 'Enter a valid email and phone number.'; end if;
 if decision='Accepted' and amount>0 then
  if qr is null then raise exception 'The host must add the payment QR first.'; end if;
  if payer is null or length(trim(payer)) not between 1 and 100 or payer !~ '[^[:space:]]' then raise exception 'Enter the paying account holder name.'; end if;
  decision:='Verifying';
 end if;
 update public.selection_letters set status=decision,payer_name=case when decision='Verifying' then trim(payer) end,ever_accepted=ever_accepted or decision='Accepted',
 contact_email=case when decision in ('Accepted','Verifying') then mail else '' end,
 mobile=case when decision in ('Accepted','Verifying') then $5 else '' end,responded_at=clock_timestamp() where id=letter_id and recipient=auth.uid() and status='Pending' and version=expected;
 if not found then raise exception 'This letter changed or was already answered. Reload to check.'; end if;
 return decision;
end $$;
create function public.answer_selection(letter_id uuid,expected int,decision text,mail text,mobile text,payer text) returns text language sql security invoker set search_path='' as $$select private.answer_selection(letter_id,expected,decision,mail,mobile,payer)$$;


create function private.verify_selection(letter_id uuid,expected int) returns text language plpgsql security definer set search_path='' as $$
begin
 update public.selection_letters set status='Accepted',verified_at=clock_timestamp(),ever_accepted=true,version=version+1
 where id=letter_id and host_id=auth.uid() and status='Verifying' and version=expected;
 if not found then raise exception 'Only the host can verify a current payment submission. Refresh the list.'; end if;
 return 'Accepted';
end $$;
create function public.verify_selection(letter_id uuid,expected int) returns text language sql security invoker set search_path='' as $$select private.verify_selection(letter_id,expected)$$;
revoke all on function private.answer_selection(uuid,int,text,text,text,text),public.answer_selection(uuid,int,text,text,text,text),private.verify_selection(uuid,int),public.verify_selection(uuid,int) from public,anon;
grant execute on function private.answer_selection(uuid,int,text,text,text,text),public.answer_selection(uuid,int,text,text,text,text),private.verify_selection(uuid,int),public.verify_selection(uuid,int) to authenticated;
create or replace function private.withdraw_selection(letter_id uuid, expected int, whole boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 select b.id into target from public.selection_batches b join public.selection_letters l on l.batch_id=b.id
 where b.host_id=auth.uid() and l.id=letter_id and b.revision=expected for update of b;
 if not found then raise exception 'List changed or unavailable. Refresh and try again.'; end if;
 perform 1 from public.selection_letters where batch_id=target for update;
 if whole is not true and exists(select from public.selection_letters where batch_id=target and id=letter_id and (ever_accepted or status in ('Accepted','Verifying'))) then raise exception 'Submitted or accepted players cannot be removed individually.'; end if;
 delete from public.selection_letters where batch_id=target and (whole or id=letter_id);
 if not exists(select from public.selection_letters where batch_id=target) then
  delete from public.selection_batches where id=target;
  return true;
 end if;
 update public.selection_batches set revision=revision+1,updated_at=clock_timestamp() where id=target;
 return false;
end $$;

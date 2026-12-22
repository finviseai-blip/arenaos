alter table public.trials add column maps text check(maps ~ '^https://(maps[.]app[.]goo[.]gl/|goo[.]gl/maps/|(www[.])?google[.]com/maps|maps[.]google[.]com/)'), add column fee numeric(12,2) not null default 0 check(fee>=0),add column qr text,add check ((fee>0)=(qr is not null));
alter table public.trial_applications add column status text not null default 'Accepted' check(status in ('Accepted','Verifying','Rejected')),add column proof text;
alter table public.selection_letters add column proof text;
create table public.trial_templates(
 trial_id uuid primary key references public.trials on delete cascade,
 host_id uuid not null references public.profiles on delete cascade,
 fixed jsonb not null,fee numeric(12,2) not null check(fee>=0)
);
alter table public.trial_templates enable row level security;
revoke all on public.trial_templates from public,anon,authenticated;
grant select on public.trial_templates to authenticated;
create policy own_template on public.trial_templates for select to authenticated using(host_id=(select auth.uid()));
revoke insert(title,team,venue,trial_date,deadline,details) on public.trials from authenticated;
create function private.publish_trial(info jsonb,letter jsonb,price numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tid uuid; k text; asset text;
begin
 if uid is null or (info->>'deadline')::date<(now() at time zone 'Asia/Kolkata')::date or price<0 or (letter->>'deadline')::date<(letter->>'issued')::date or (letter->>'deadline')::date<(info->>'trial_date')::date then raise exception 'Check trial and letter dates.';end if;
 foreach k in array array['federation','address','phone','email','reference','issued','deadline','team','tournament'] loop
 if nullif(trim(letter->>k),'') is null then raise exception 'Incomplete letter.';end if;end loop;
 if nullif(info->>'maps','') is null or (price>0)<>(letter->>'payment_qr' is not null) or info->>'qr'=letter->>'payment_qr' then raise exception 'Check map and separate payment QRs.';end if;
 foreach k in array array['logo','signature','stamp','payment_qr','qr'] loop
 asset:=case when k='qr' then info->>'qr' else letter->>k end;
 if asset is null and k in ('payment_qr','qr') then continue;end if;
 if not exists(select from storage.objects where bucket_id='selection-logos' and name=asset and starts_with(name,uid::text||'/')) then raise exception 'Upload your own images.';end if;
 end loop;
 insert into public.trials(host_id,title,team,venue,trial_date,deadline,details,maps,fee,qr)
 values(uid,info->>'title',info->>'team',info->>'venue',(info->>'trial_date')::date,(info->>'deadline')::date,info->>'details',info->>'maps',(info->>'fee')::numeric,info->>'qr') returning id into tid;
 insert into public.trial_templates values(tid,uid,letter,price);
 return tid;
end $$;
create function public.publish_trial(info jsonb,letter jsonb,price numeric) returns uuid language sql security invoker set search_path='' as $$select private.publish_trial(info,letter,price)$$;
create policy trial_qr on storage.objects for select to authenticated using(bucket_id='selection-logos' and exists(select from public.trials t where t.qr=objects.name));
create policy protect_template on storage.objects as restrictive for delete to authenticated using(bucket_id<>'selection-logos' or (not exists(select from public.trials t where t.qr=objects.name) and not exists(select from public.trial_templates x where objects.name in (x.fixed->>'logo',x.fixed->>'signature',x.fixed->>'stamp',x.fixed->>'payment_qr'))));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('payment-proofs','payment-proofs',false,5242880,array['image/webp']);
create policy upload_proof on storage.objects for insert to authenticated with check(bucket_id='payment-proofs' and starts_with(name,(select auth.uid())::text||'/') and name ~ '^[a-f0-9-]{36}/(trial|letter)/[a-f0-9-]{36}/[a-f0-9-]{36}[.]webp$');
create policy review_proof on storage.objects for select to authenticated using(bucket_id='payment-proofs' and (starts_with(name,(select auth.uid())::text||'/') or exists(select from public.trial_applications a where a.proof=objects.name) or exists(select from public.selection_letters l where l.proof=objects.name)));
create function private.check_proof(path text,kind text,target uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from storage.objects where bucket_id='payment-proofs' and name=path and starts_with(name,auth.uid()::text||'/'||kind||'/'||target::text||'/')) then raise exception 'Upload a payment screenshot.';end if;
end $$;
revoke all on function private.check_proof(text,text,uuid) from public,anon,authenticated;
grant insert(proof) on public.trial_applications to authenticated;
create or replace function private.set_trial_player() returns trigger language plpgsql security definer set search_path='' as $$
declare amount numeric;
begin
 select fee into amount from public.trials where id=new.trial_id and open and deadline>=(clock_timestamp() at time zone 'Asia/Kolkata')::date and host_id<>auth.uid() for share;
 if not found then raise exception 'Trial unavailable'; end if;
 select full_name into new.player from public.profiles where id=auth.uid();
 if amount>0 then perform private.check_proof(new.proof,'trial',new.trial_id);new.status:='Verifying';
 else new.status:='Accepted';new.proof:=null;end if;
 return new;
end $$;
create function private.review_trial(event_id uuid, member_id uuid, approve boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.trial_applications a set status=case when approve then 'Accepted' else 'Rejected' end from public.trials t where t.id=event_id and a.trial_id=t.id and t.host_id=auth.uid() and a.player_id=member_id and a.status='Verifying';
 if not found then raise exception 'Review unavailable.';end if;
end $$;
create function public.review_trial(event_id uuid,member_id uuid,approve boolean) returns void language sql security invoker set search_path='' as $$select private.review_trial(event_id,member_id,approve)$$;
create function private.respond_letter(letter_id uuid,expected int,decision text,mail text,mobile text,payer text,screenshot text) returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
 result:=private.answer_selection(letter_id,expected,decision,mail,mobile,payer);
 if result='Verifying' then perform private.check_proof(screenshot,'letter',letter_id);update public.selection_letters set proof=screenshot where id=letter_id;end if;
 return result;
end $$;
create function public.respond_letter(letter_id uuid,expected int,decision text,mail text,mobile text,payer text,screenshot text) returns text language sql security invoker set search_path='' as $$select private.respond_letter($1,$2,$3,$4,$5,$6,$7)$$;
revoke all on function private.publish_trial(jsonb,jsonb,numeric), public.publish_trial(jsonb,jsonb,numeric), private.review_trial(uuid,uuid,boolean), public.review_trial(uuid,uuid,boolean), private.respond_letter(uuid,int,text,text,text,text,text),public.respond_letter(uuid,int,text,text,text,text,text) from public,anon;
grant execute on function private.publish_trial(jsonb,jsonb,numeric), public.publish_trial(jsonb,jsonb,numeric), private.review_trial(uuid,uuid,boolean), public.review_trial(uuid,uuid,boolean), private.respond_letter(uuid,int,text,text,text,text,text),public.respond_letter(uuid,int,text,text,text,text,text) to authenticated;
create function private.applied_ids() returns setof uuid language sql stable security definer set search_path='' as $$select trial_id from public.trial_applications where player_id=auth.uid()$$;
revoke all on function private.applied_ids() from public,anon;
grant execute on function private.applied_ids() to authenticated;
create policy applied_trials on public.trials for select to authenticated using(id in (select private.applied_ids()));
create index proof_trial on public.trial_applications(proof) where proof is not null;
create index proof_letter on public.selection_letters(proof) where proof is not null;
create function private.reset_letter_proof() returns trigger language plpgsql set search_path='' as $$begin if new.status='Pending' then new.proof:=null;end if;return new;end $$;
create trigger reset_letter_proof before update on public.selection_letters for each row execute function private.reset_letter_proof();

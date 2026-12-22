-- Previously sent selection batches are independent records.
create table private.trial_cleanup (
 path text primary key,
 host_id uuid not null references auth.users on delete cascade
);
alter table private.trial_cleanup enable row level security;
revoke all on private.trial_cleanup from public,anon,authenticated;
create function private.can_clean_trial(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.trial_cleanup where path=object_name and host_id=auth.uid())
$$;
create policy trial_receipt_cleanup_read on storage.objects for select to authenticated
 using(bucket_id='payment-proofs' and private.can_clean_trial(name));
create policy trial_receipt_cleanup_delete on storage.objects for delete to authenticated
 using(bucket_id='payment-proofs' and private.can_clean_trial(name));
create function private.remove_trial(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.trials; f jsonb; files text[]; receipts text[];
begin
 select * into t from public.trials where id=target and host_id=auth.uid() for update;
 if not found then raise exception 'Trial unavailable or already removed.'; end if;
 select fixed into f from public.trial_templates where trial_id=target;
 select coalesce(array_agg(proof),'{}') into receipts from public.trial_applications where trial_id=target and proof is not null;
 insert into private.trial_cleanup(path,host_id) select unnest(receipts),auth.uid();
 delete from public.trials where id=target and host_id=auth.uid();
 select coalesce(array_agg(distinct key),'{}') into files from unnest(array[t.qr,f->>'logo',f->>'stamp',f->>'signature',f->>'payment_qr']) key
 where starts_with(key,auth.uid()::text||'/')
 and not exists(select from public.selection_batches b where key in (b.logo,b.signature,b.stamp,b.payment_qr))
 and not exists(select from public.trials r where r.qr=key)
 and not exists(select from public.trial_templates s where key in (s.fixed->>'logo',s.fixed->>'signature',s.fixed->>'stamp',s.fixed->>'payment_qr'));
 return jsonb_build_object('files',files,'receipts',receipts);
end $$;
create function public.remove_trial(target uuid) returns jsonb language sql security invoker set search_path='' as $$select private.remove_trial(target)$$;
create function private.finish_trial_cleanup() returns void language sql security definer set search_path='' as $$
 delete from private.trial_cleanup c where host_id=auth.uid() and not exists(select from storage.objects o where o.bucket_id='payment-proofs' and o.name=c.path)
$$;
create function public.finish_trial_cleanup() returns void language sql security invoker set search_path='' as $$select private.finish_trial_cleanup()$$;
revoke all on function private.can_clean_trial(text),private.remove_trial(uuid),public.remove_trial(uuid),private.finish_trial_cleanup(),public.finish_trial_cleanup() from public,anon;
grant execute on function private.can_clean_trial(text),private.remove_trial(uuid),public.remove_trial(uuid),private.finish_trial_cleanup(),public.finish_trial_cleanup() to authenticated;

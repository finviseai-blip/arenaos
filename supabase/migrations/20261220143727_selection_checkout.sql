create table public.selection_payments(
 id uuid primary key default gen_random_uuid(),
 letter_id uuid not null references public.selection_letters on delete cascade,
 recipient uuid not null, version integer not null, amount numeric(12,2) not null check(amount>0),
 merchant text not null, link_id text unique, mail text not null, mobile text not null,
 state text not null default 'creating' check(state in ('creating','active','paid','closed')),
 created_at timestamptz not null default now(), paid_at timestamptz, last_check timestamptz not null default now()
);
create unique index one_checkout on public.selection_payments(letter_id) where state<>'closed';
alter table public.selection_payments enable row level security;
revoke all on public.selection_payments from public,anon,authenticated;
grant select,insert,update,delete on public.selection_payments to service_role;

create function private.validate_checkout() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from public.selection_letters l join public.selection_batches b on l.batch_id=b.id
 where l.id=new.letter_id and l.recipient=new.recipient and l.version=new.version and l.fee=new.amount
 and l.status='Pending' and b.deadline>=(clock_timestamp() at time zone 'Asia/Kolkata')::date for update of l;
 if not found then raise exception 'Letter changed or expired. Refresh before paying.'; end if;
 return new;
end $$;
create trigger validate_checkout before insert on public.selection_payments for each row execute function private.validate_checkout();

create function private.guard_checkout() returns trigger language plpgsql security definer set search_path='' as $$
declare payment public.selection_payments;
begin
 select * into payment from public.selection_payments where letter_id=old.id and state<>'closed';
 if payment.state in ('active','creating') then raise exception 'Finish or cancel the active Razorpay checkout before changing this letter.'; end if;
 if tg_op='DELETE' then return old; end if;
 if payment.state='paid' and new.version<>old.version then raise exception 'Paid letters cannot be revised. Create a new list for changes.'; end if;
 if new.status='Accepted' and old.status<>'Accepted' and new.fee>0 and
   (payment.state is distinct from 'paid' or payment.version<>new.version or payment.amount<>new.fee) then
  raise exception 'Complete Razorpay payment to accept this letter.';
 end if;
 return new;
end $$;
create trigger guard_checkout before update or delete on public.selection_letters for each row execute function private.guard_checkout();

create function public.settle_selection(checkout uuid,provider_id text,account text,verified_amount numeric)
returns void language plpgsql security invoker set search_path='' as $$
declare p public.selection_payments;
begin
 select * into p from public.selection_payments where id=checkout and link_id=provider_id and merchant=account and amount=verified_amount for update;
 if not found or p.state not in ('active','paid') then raise exception 'Payment unavailable.'; end if;
 if p.state='paid' then return; end if;
 update public.selection_payments set state='paid',paid_at=now() where id=p.id;
 update public.selection_letters set status='Accepted',ever_accepted=true,contact_email=p.mail,mobile=p.mobile,responded_at=now()
 where id=p.letter_id and recipient=p.recipient and status='Pending' and version=p.version and fee=p.amount;
 if not found then raise exception 'Payment needs reconciliation.'; end if;
end $$;
revoke all on function public.settle_selection(uuid,text,text,numeric), private.validate_checkout(), private.guard_checkout() from public,anon,authenticated;
grant execute on function public.settle_selection(uuid,text,text,numeric) to service_role;

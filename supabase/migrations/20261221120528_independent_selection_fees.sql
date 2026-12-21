create table public.selection_payments(
 id uuid primary key default gen_random_uuid(),
 letter_id uuid not null references public.selection_letters on delete cascade,
 recipient uuid not null, version integer not null, amount numeric(12,2) not null check(amount>0),
 merchant text not null, link_id text unique, capture_id text unique,
 state text not null default 'creating' check(state in ('creating','active','paid','closed')),
 created_at timestamptz not null default now(), paid_at timestamptz, last_check timestamptz not null default now()
);
create unique index one_checkout on public.selection_payments(letter_id) where state<>'closed';
alter table public.selection_payments enable row level security;
revoke all on public.selection_payments from public,anon,authenticated;
grant select,insert,update,delete on public.selection_payments to service_role;

create function private.validate_checkout() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from public.selection_letters l
 where l.id=new.letter_id and l.recipient=new.recipient and l.version=new.version and l.fee=new.amount
 and l.status='Accepted' for update of l;
 if not found then raise exception 'Letter changed. Refresh before paying.'; end if;
 return new;
end $$;
create trigger validate_checkout before insert on public.selection_payments for each row execute function private.validate_checkout();

create function public.settle_selection(checkout uuid,provider_id text,account text,verified_amount numeric,capture text)
returns void language plpgsql security invoker set search_path='' as $$
declare p public.selection_payments;
begin
 select * into p from public.selection_payments where id=checkout and link_id=provider_id and merchant=account and amount=verified_amount for update;
 if not found or p.state not in ('active','paid') then raise exception 'Payment unavailable.'; end if;
 if p.state='paid' then return; end if;
 update public.selection_payments set state='paid',paid_at=now(),capture_id=capture where id=p.id;
end $$;
revoke all on function public.settle_selection(uuid,text,text,numeric,text), private.validate_checkout() from public,anon,authenticated;
grant execute on function public.settle_selection(uuid,text,text,numeric,text) to service_role;

create index checkout_refresh on public.selection_payments(last_check) where state='active';
create function private.my_selection_fees() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',l.id,'version',l.version,'player',l.player,'fee',coalesce(p.amount,l.fee),
 'tournament',b.tournament,'team',b.team,'reference',b.reference,'federation',b.federation,
 'state',coalesce(p.state,'due'),'paid_at',p.paid_at,'receipt',p.capture_id
 ) order by (p.state='paid') is true,l.responded_at desc),'[]'::jsonb)
 from public.selection_letters l join public.selection_batches b on b.id=l.batch_id
 left join public.selection_payments p on p.letter_id=l.id and p.recipient=l.recipient and p.state<>'closed'
 where l.recipient=auth.uid() and l.status='Accepted' and l.fee>0
$$;
create function public.my_selection_fees() returns jsonb language sql stable security invoker set search_path='' as $$
 select private.my_selection_fees()
$$;
revoke all on function private.my_selection_fees(), public.my_selection_fees() from public,anon;
grant execute on function private.my_selection_fees(), public.my_selection_fees() to authenticated;

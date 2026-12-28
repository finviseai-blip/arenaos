create table private.privacy_inbox(
 id bigint generated always as identity primary key,
 email text not null check(length(email) between 3 and 254),
 topic text not null check(topic in ('Access or correct data','Account deletion','Privacy question','Guardian request')),
 message text not null check(length(message) between 5 and 1000),
 received_at timestamptz not null default now()
);
alter table private.privacy_inbox enable row level security;
revoke all on private.privacy_inbox from public,anon,authenticated;
create function public.arena_privacy_contact(sender text,category text,details text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(28439812);
 if (select count(*) from private.privacy_inbox where received_at>now()-interval '1 hour')>=100
 or (select count(*) from private.privacy_inbox where email=sender and received_at>now()-interval '1 hour')>=3
 then return false; end if;
 insert into private.privacy_inbox(email,topic,message) values(sender,category,details);
 return true;
end $$;
revoke all on function public.arena_privacy_contact(text,text,text) from public,anon,authenticated;
grant execute on function public.arena_privacy_contact(text,text,text) to service_role;

create table public.trials (
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 120),
 team text not null check(length(trim(team)) between 1 and 100),
 venue text not null check(length(trim(venue)) between 1 and 180),
 trial_date date not null,
 deadline date not null check(deadline<=trial_date),
 details text not null check(length(trim(details)) between 1 and 1200),
 open boolean not null default true
);
create index trials_host on public.trials(host_id);
create index trials_deadline on public.trials(deadline) where open;
create table public.trial_applications (
 trial_id uuid references public.trials on delete cascade,
 player_id uuid default auth.uid() references public.profiles on delete cascade,
 player text not null,
 applied_at timestamptz default now() not null,
 primary key(trial_id,player_id)
);
create index applications_player on public.trial_applications(player_id);
alter table public.trials enable row level security;
alter table public.trial_applications enable row level security;
revoke all on public.trials,public.trial_applications from public,anon,authenticated;
grant select,insert(title,team,venue,trial_date,deadline,details),update(open) on public.trials to authenticated;
grant select,insert(trial_id) on public.trial_applications to authenticated;
create policy trials_visible on public.trials for select to authenticated using(host_id=(select auth.uid()) or (open and deadline>=(now() at time zone 'Asia/Kolkata')::date));
create policy trials_new on public.trials for insert to authenticated with check(host_id=(select auth.uid()) and deadline>=(now() at time zone 'Asia/Kolkata')::date);
create policy trials_host on public.trials for update to authenticated using(host_id=(select auth.uid())) with check(host_id=(select auth.uid()));
create policy applications_read on public.trial_applications for select to authenticated using(player_id=(select auth.uid()) or exists(select 1 from public.trials t where t.id=trial_id and t.host_id=(select auth.uid())));
create policy applications_new on public.trial_applications for insert to authenticated with check(player_id=(select auth.uid()) and exists(select 1 from public.trials t where t.id=trial_id and t.host_id<>auth.uid() and t.open and t.deadline>=(now() at time zone 'Asia/Kolkata')::date));
create function private.set_trial_player() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.trials where id=new.trial_id and open and deadline>=(clock_timestamp() at time zone 'Asia/Kolkata')::date and host_id<>auth.uid() for share;
 if not found then raise exception 'Trial unavailable'; end if;
 select full_name into new.player from public.profiles where id=auth.uid();
 return new;
end $$;
revoke all on function private.set_trial_player() from public,anon,authenticated;
create trigger set_trial_player before insert on public.trial_applications for each row execute function private.set_trial_player();

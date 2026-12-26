create schema academy;
revoke all on schema academy from public,anon,authenticated;
create table academy.roles(uid uuid primary key references public.profiles on delete cascade, role text not null check(role in ('Coach','Player')));
create table academy.schools(id uuid primary key default gen_random_uuid(),owner uuid unique not null references public.profiles,name text not null,sport text not null,contact text not null,description text,logo text);
create table academy.branches(id uuid primary key default gen_random_uuid(),school uuid not null references academy.schools,name text not null,address text not null,city text not null,state text not null,pin text not null check(pin ~ '^[1-9][0-9]{5}$'),map text not null check(map ~ '^https://(maps[.]app[.]goo[.]gl/|goo[.]gl/maps/|(www[.])?google[.]com/maps|maps[.]google[.]com/).+'),phone text not null check(phone ~ '^[+]?[0-9]{7,15}$'),qr text not null,unique(school,name));
create table academy.days(branch uuid references academy.branches,since date,dow int check(dow between 0 and 6),primary key(branch,since,dow));
create table academy.plans(branch uuid references academy.branches,months int check(months in (1,3,6,12)),amount numeric(10,2) not null check(amount>0),primary key(branch,months));
create table academy.media(branch uuid references academy.branches,path text,primary key(branch,path));
create table academy.slots(id uuid primary key default gen_random_uuid(),branch uuid not null references academy.branches,name text,starts time not null,ends time not null,capacity int check(capacity>0),listed boolean not null default true,check(starts<ends),unique(branch,starts,ends));
create table academy.requests(id uuid primary key default gen_random_uuid(),player uuid not null references public.profiles,branch uuid not null references academy.branches,slot uuid not null references academy.slots,proposed uuid references academy.slots,joined date not null,status text not null default 'Requested' check(status in ('Requested','Proposed','Accepted','Active','Rejected','Removed','Cancelled')),dob date not null,guardian text,emergency text not null,created timestamptz default now(),closed date);
create unique index one_enrollment on academy.requests(player) where status in ('Requested','Proposed','Accepted','Active');
create index request_branch on academy.requests(branch,slot);
create index request_player on academy.requests(player);
create table academy.members(id uuid primary key references academy.requests,due date not null,plan int not null,remarks text);
create table academy.assignments(member uuid references academy.requests,since date,slot uuid not null references academy.slots,primary key(member,since));
create table academy.payments(id uuid primary key default gen_random_uuid(),member uuid not null references academy.requests,months int not null,amount numeric(10,2) not null,reference text unique not null check(reference ~ '^[A-Z0-9]{6,64}$'),proof text unique not null,paid date not null,starts date not null,ends date not null,due date not null,submitted timestamptz default now(),status text default 'Pending' check(status in ('Pending','Approved','Rejected')),reason text,reviewed timestamptz);
create unique index one_pending on academy.payments(member) where status='Pending';
create index pay_history on academy.payments(member,starts);
create table academy.transactions(payment uuid primary key references academy.payments,approved_by uuid references public.profiles,approved_at timestamptz default now());
create table academy.holidays(branch uuid references academy.branches,day date,reason text not null,primary key(branch,day));
create table academy.attendance(member uuid references academy.requests,day date,slot uuid not null references academy.slots,mark text not null check(mark in ('Present','Absent')),primary key(member,day));
create table academy.reports(id uuid primary key default gen_random_uuid(),member uuid not null references academy.requests,day date not null,slot uuid references academy.slots,stats jsonb not null,notes text,feedback text,status text not null default 'Pending' check(status in ('Pending','Approved','Rejected')),unique(member,day));
create table academy.results(report uuid primary key references academy.reports,stats jsonb not null,approved timestamptz default now());
create table academy.leaves(id uuid primary key default gen_random_uuid(),member uuid not null references academy.requests,day date not null,reason text not null,status text default 'Pending',unique(member,day));
create table academy.alerts(id bigint generated always as identity primary key,recipient uuid not null references public.profiles,category text not null,message text not null,created timestamptz default now(),seen boolean default false,dedupe text,unique(recipient,dedupe));
create index inbox on academy.alerts(recipient,created desc);
create table academy.posts(id uuid primary key default gen_random_uuid(),owner uuid not null references public.profiles,message text not null,scheduled timestamptz not null,delivered timestamptz);
create table academy.targets(post uuid references academy.posts,member uuid references academy.requests,primary key(post,member));
create table academy.activity(id bigint generated always as identity primary key,owner uuid references public.profiles,branch uuid,member uuid,action text,created timestamptz default now());
do $$declare t text;begin for t in select tablename from pg_tables where schemaname='academy' loop execute format('alter table academy.%I enable row level security',t);end loop;end$$;
revoke all on all tables in schema academy from anon,authenticated,public;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)values('academy-assets','academy-assets',false,26214400,array['image/webp','video/mp4','video/webm']);
create function private.academy_access(k text) returns boolean language sql stable security definer set search_path=academy,pg_catalog as $$
select starts_with(k,auth.uid()::text||'/') or exists(select from schools where logo=k) or exists(select from media where path=k)
 or exists(select from branches b join requests r on r.branch=b.id where b.qr=k and r.player=auth.uid() and r.status in ('Active','Accepted'))
 or exists(select from payments p join requests r on r.id=p.member join branches b on b.id=r.branch join schools s on s.id=b.school where proof=k and s.owner=auth.uid())$$;
revoke all on function private.academy_access(text) from public,anon;
grant execute on function private.academy_access(text) to authenticated;
create policy academy_upload on storage.objects for insert to authenticated with check(bucket_id='academy-assets' and starts_with(name,(select auth.uid())::text||'/') and name ~ '^[0-9a-f-]{36}/(public|qr|proof)/[0-9a-f-]{36}[.](webp|mp4|webm)$');
create policy academy_read on storage.objects for select to authenticated using(bucket_id='academy-assets' and private.academy_access(name));
create function academy.asset(k text,kind text) returns text language plpgsql set search_path=pg_catalog as $$
begin if not exists(select from storage.objects where bucket_id='academy-assets' and name=k and starts_with(k,auth.uid()::text||'/'||kind||'/') and (kind='public' or right(k,5)='.webp')) then raise exception 'Upload a valid % file.',kind;end if;return k;end$$;
create function academy.required(v text,n int default 120) returns text language plpgsql as $$begin if coalesce(length(trim(v)),0) not between 1 and n then raise exception 'Check required fields and text length.';end if;return trim(v);end$$;
create function academy.working(b uuid,d date) returns boolean language sql stable set search_path=academy,pg_catalog as $$
select exists(select from days where branch=b and since=(select max(since) from days where branch=b and since<=d) and dow=extract(dow from d)) and not exists(select from holidays where branch=b and day=d)$$;
create function academy.ping(u uuid,c text,v text,k text default null) returns void language sql set search_path=academy,pg_catalog as $$
 insert into alerts(recipient,category,message,dedupe) values(u,c,v,k) on conflict do nothing$$;
create function academy.tick() returns void language plpgsql security definer set search_path=academy,pg_catalog set timezone='Asia/Kolkata' as $$
declare x record;i int;msg text;k text;
begin
 for x in select * from posts where delivered is null and scheduled<=now() for update skip locked loop
 insert into alerts(recipient,category,message,dedupe) select player,'Announcement',x.message,x.id::text from targets t join requests r on t.member=r.id where t.post=x.id and r.status='Active' on conflict do nothing;
 update posts set delivered=now() where id=x.id;
 end loop;
 for x in select r.id,r.player,m.due,b.name,s.owner,p.full_name,l.starts,f.amount from requests r join members m on m.id=r.id join branches b on b.id=r.branch join schools s on s.id=b.school join public.profiles p on p.id=r.player join slots l on l.id=r.slot join plans f on f.branch=b.id and f.months=m.plan where r.status='Active' and m.due<=current_date+3 for update of r skip locked loop
 if exists(select from payments where member=x.id and status='Pending') then continue;end if;
 i:=current_date-x.due;
 if i>3 then update requests set status='Removed',closed=current_date where id=x.id;msg:='Membership removed for unpaid fees.';
 else msg:=(array['Your academy fees are due in 3 days.','Your academy fees are due in 2 days.','Your academy fees are due tomorrow.','Your academy fees are due today.','Your academy fees are overdue by 1 day.','Your academy fees are overdue by 2 days.','Final reminder. Pay your academy fees today to avoid removal.'])[i+4];end if;
 k:=x.id::text||':'||x.due||':'||i;
 perform ping(x.player,'Fees',msg,k);
 perform ping(x.owner,'Fees',concat(x.full_name,' · ',x.name,' · ',to_char(x.starts,'HH12:MI AM'),' · ₹',x.amount,' · ',replace(msg,'Your academy fees','Fees')),k);
 end loop;
end$$;
create extension if not exists pg_cron;
select cron.schedule('arena-academy-minute','* * * * *','select academy.tick()');

create function academy.snapshot() returns jsonb language sql stable set search_path=academy,pg_catalog as $$
with me as (select auth.uid() u,(select role from roles where uid=auth.uid()) kind),
s as (select a.* from schools a,me where a.owner=u or kind='Player'),
b as (select * from branches where school in(select id from s)),
r as (select a.* from requests a,me where player=u or branch in(select id from b where school in(select id from s where owner=u))),
pay as (select * from payments where member in(select id from r))
select jsonb_build_object('role',kind,'today',current_date,'now',localtime,
'schools',(select jsonb_agg(to_jsonb(s)-'owner') from s),
'branches',(select jsonb_agg((to_jsonb(b)-'qr')||jsonb_build_object('qr',case when kind='Coach' or exists(select from r where branch=b.id and status in ('Accepted','Active')) then qr end)) from b),
'days',(select jsonb_agg(t) from days t where branch in(select id from b)),
'plans',(select jsonb_agg(t) from plans t where branch in(select id from b)),
'media',(select jsonb_agg(t) from media t where branch in(select id from b)),
'holidays',(select jsonb_agg(t) from holidays t where branch in(select id from b)),
'slots',(select jsonb_agg(to_jsonb(t)||jsonb_build_object('used',(select count(*) from requests where slot=t.id and status in ('Accepted','Active')))) from slots t where branch in(select id from b)),
'requests',(select jsonb_agg(to_jsonb(r)||jsonb_build_object('name',p.full_name,'picture',p.profile_picture,'email',p.email,'phone',p.phone,'due',m.due,'plan',m.plan,'remarks',m.remarks) order by r.created desc) from r join public.profiles p on p.id=r.player left join members m on m.id=r.id),
'attendance',(select jsonb_agg(t) from attendance t where member in(select id from r)),
'assignments',(select jsonb_agg(t) from assignments t where member in(select id from r)),
'reports',(select jsonb_agg(t) from reports t where member in(select id from r)),
'leaves',(select jsonb_agg(t) from leaves t where member in(select id from r)),
'payments',(select jsonb_agg(pay order by submitted desc) from pay),
'posts',(select jsonb_agg(t order by scheduled desc) from posts t where owner=u),
'activity',(select jsonb_agg(t) from (select * from activity where owner=u order by id desc limit 250)t),
'alerts',(select jsonb_agg(t order by id desc) from alerts t where recipient=u)) from me$$;

create function academy.save_school(p jsonb) returns void language plpgsql set search_path=academy,pg_catalog as $$
declare v_s uuid;v_b uuid;j jsonb;k jsonb;x int;v_id uuid;
begin
 insert into schools(owner,name,sport,contact,description,logo) values(auth.uid(),required(p->>'name'),required(p->>'sport'),required(p->>'contact'),left(p->>'description',2000),case when length(p->>'logo')>0 then asset(p->>'logo','public') end)
 on conflict(owner) do update set name=excluded.name,sport=excluded.sport,contact=excluded.contact,description=excluded.description,logo=excluded.logo returning id into v_s;
 if coalesce(jsonb_array_length(p->'branches'),0)=0 then raise exception 'Add a branch.';end if;
 for j in select * from jsonb_array_elements(p->'branches') loop
 v_b:=coalesce((j->>'id')::uuid,gen_random_uuid());
 insert into branches values(v_b,v_s,required(j->>'name'),required(j->>'address',500),required(j->>'city'),required(j->>'state'),j->>'pin',j->>'map',j->>'phone',asset(j->>'qr','qr'))
 on conflict(id) do update set name=excluded.name,address=excluded.address,city=excluded.city,state=excluded.state,pin=excluded.pin,map=excluded.map,phone=excluded.phone,qr=excluded.qr where branches.school=v_s;
 if not found then raise exception 'Branch unavailable.';end if;
 delete from media where branch=v_b;
 insert into media select v_b,asset(value,'public') from jsonb_array_elements_text(j->'media');
 delete from days where branch=v_b and since=current_date;
 insert into days select v_b,current_date,value::int from jsonb_array_elements_text(j->'days');
 if not found then raise exception 'Choose at least one class day.';end if;
 if exists(select from attendance a join requests r on r.id=a.member where r.branch=v_b and a.day=current_date and not working(v_b,current_date)) then raise exception 'Keep today enabled because attendance has been recorded.';end if;
 foreach x in array array[1,3,6,12] loop
 insert into plans values(v_b,x,(j->'fees'->>x::text)::numeric) on conflict(branch,months) do update set amount=excluded.amount;
 end loop;
 update slots set listed=false where branch=v_b;
 for k in select * from jsonb_array_elements(j->'slots') loop
 insert into slots(branch,name,starts,ends,capacity) values(v_b,left(k->>'name',80),(k->>'starts')::time,(k->>'ends')::time,nullif(k->>'capacity','')::int)
 on conflict(branch,starts,ends) do update set name=excluded.name,capacity=excluded.capacity,listed=true where not slots.listed returning id into v_id;
 if not found then raise exception 'Duplicate training times.';end if;
 if (k->>'capacity')<>'' and nullif(k->>'capacity','')::int < (select count(*) from requests where slot=v_id and status in ('Active','Accepted')) then raise exception 'Capacity is below current enrollment.';end if;
 end loop;
 if not exists(select from slots where branch=v_b and listed) then raise exception 'Add a slot.';end if;
 if exists(select from requests r join slots l on l.id in(r.slot,r.proposed) where r.branch=v_b and not listed and status in ('Active','Accepted','Requested','Proposed')) then raise exception 'Move players or resolve requests before retiring a slot. Add the new time first.';end if;
 end loop;
end$$;
create function academy.session_slot(m uuid,d date) returns uuid language sql stable set search_path=academy,pg_catalog as $$
select slot from assignments where member=m and since<=d order by since desc limit 1$$;
create function academy.check_stats(v jsonb) returns jsonb language plpgsql as $$
begin
 if jsonb_typeof(v) is distinct from 'object' or length(v::text)>3000 then raise exception 'Invalid statistics.';end if;
 if exists(select from jsonb_each(v) where length(key)>50 or case when key='Position' then jsonb_typeof(value)<>'string' or length(value::text)>100 else value::text !~ '^[0-9]{1,6}([.][0-9]{1,2})?$' end) then raise exception 'Check performance fields.';end if;return v;
end$$;

create function private.academy_action(op text,p jsonb) returns jsonb language plpgsql security definer set search_path=academy,pg_catalog set timezone='Asia/Kolkata' as $$
declare
 v_u uuid:=auth.uid();v_role text;v_coach bool;v_b uuid:=(p->>'branch')::uuid;v_m uuid:=(p->>'member')::uuid;
 v_l uuid:=(p->>'slot')::uuid;v_id uuid:=(p->>'id')::uuid;v_d date:=(p->>'day')::date;
 v_owner uuid;v_name text;v_person text;v_r requests;v_pay payments;v_slot slots;v_start date;v_due date;v_months int;v_amount numeric;
 v_status text:=p->>'status';v_reason text:=left(p->>'reason',1000);v_old text; j jsonb;v_stats jsonb;v_date date;
begin
 if v_u is null or op is null or jsonb_typeof(p) is distinct from 'object' or length(p::text)>250000 then raise exception 'Sign in or reduce request size.';end if;
 select role into v_role from roles where uid=v_u;
 if op='unread' then return to_jsonb((select count(*) from alerts where recipient=v_u and not seen));end if;
 if op='state' then return snapshot();end if;
 if op='role' then insert into roles values(v_u,p->>'role');return snapshot();end if;
 if v_role is null then raise exception 'Choose a role.';end if;
 v_coach:=v_role='Coach';
 if op='read' then update alerts set seen=true where recipient=v_u and (p->>'alert' is null or id=(p->>'alert')::bigint);return snapshot();end if;
 if v_m is not null then
 select * into strict v_r from requests where id=v_m for update;
 v_b:=v_r.branch;
 select full_name into v_person from public.profiles where id=v_r.player;
 end if;
 if v_b is not null then
 select s.owner,s.name||' · '||b.name into strict v_owner,v_name from branches b join schools s on s.id=b.school where b.id=v_b;
 end if;
 if v_coach then
 if op not in ('save','post') and v_owner is distinct from v_u then raise exception 'Coach access denied.';end if;
 insert into activity(owner,branch,member,action) values(v_u,v_b,v_m,op||coalesce(' · '||v_status,''));
 elsif v_m is not null and v_r.player is distinct from v_u then raise exception 'Player access denied.';end if;
 if op='save' and v_coach then perform save_school(p);
 elsif op='post' and v_coach then
 insert into posts(owner,message,scheduled) values(v_u,required(p->>'message',1500),coalesce(nullif(p->>'scheduled','')::timestamptz,now())) returning id into v_id;
 insert into targets select v_id,r.id from requests r join branches b on b.id=r.branch join schools s on s.id=b.school where s.owner=v_u and r.status='Active' and (p->'targets') ? r.id::text;
 if not found then raise exception 'Select active players.';end if;
 elsif op in ('join','propose','accept','confirm','move') then
 if op='accept' then v_l:=v_r.slot;elsif op='confirm' then v_l:=v_r.proposed;end if;
 select * into strict v_slot from slots where id=v_l and branch=v_b and listed for update;
 if v_slot.capacity <= (select count(*) from requests where slot=v_l and status in ('Active','Accepted') and id is distinct from v_m) then raise exception 'This slot is full.';end if;
 if op='join' and not v_coach and v_m is null then
 v_date:=(p->>'dob')::date;
 if (p->>'emergency') !~ '^[+]?[0-9]{7,15}$' then raise exception 'Enter a valid emergency number.';end if;
 if v_date>=current_date or v_date<current_date-interval '120 years' or v_d<current_date or not working(v_b,v_d) then raise exception 'Check birth date and choose a working day from today.';end if;
 if v_date>current_date-interval '18 years' then perform required(p->>'guardian',200);end if;
 insert into requests(player,branch,slot,joined,dob,guardian,emergency) values(v_u,v_b,v_l,v_d,v_date,left(p->>'guardian',200),required(p->>'emergency'));
 perform ping(v_owner,'Join',concat((select full_name from public.profiles where id=v_u),' requested ',v_name));
 elsif op='propose' and v_coach and v_r.status='Requested' and v_l<>v_r.slot then
 update requests set status='Proposed',proposed=v_l where id=v_m;
 perform ping(v_r.player,'Join',v_name||' proposed a different slot. Confirm to continue.');
 elsif (op='accept' and v_coach and v_r.status='Requested') or (op='confirm' and not v_coach and v_r.status='Proposed') then
 update requests set status='Accepted',slot=v_l,proposed=null where id=v_m;
 perform ping(v_r.player,'Fees',v_name||' · Approved! Select your membership plan.');
 if op='confirm' then perform ping(v_owner,'Join',v_person||' confirmed your slot.');end if;
 elsif op='move' and v_coach and v_r.status='Active' then
 update requests set slot=v_l where id=v_m;
 insert into assignments values(v_m,greatest(v_r.joined,current_date),v_l) on conflict(member,since) do update set slot=excluded.slot;
 perform ping(v_r.player,'Join',v_name||' · New training time '||to_char(v_slot.starts,'HH12:MI AM'));
 else raise exception 'Invalid enrollment change.';end if;
 elsif (op='reject' and v_coach and v_r.status in ('Requested','Proposed')) or (op='cancel' and not v_coach and v_r.status in ('Requested','Proposed','Accepted')) or (op='remove' and v_coach and v_r.status in ('Active','Accepted')) then
 if exists(select from payments where member=v_m and status='Pending') then raise exception 'Payment is under review.';end if;
 v_status:=case op when 'reject' then 'Rejected' when 'cancel' then 'Cancelled' else 'Removed' end;
 update requests set status=v_status,closed=current_date where id=v_m;
 perform ping(case when v_coach then v_r.player else v_owner end,'Join',concat(v_name,' · ',v_person,' · ',v_status));
 elsif op='remarks' and v_coach then update members set remarks=v_reason where id=v_m;
 elsif op='pay' and not v_coach and v_r.status in ('Accepted','Active') then
 v_months:=(p->>'months')::int;
 select amount into strict v_amount from plans where branch=v_b and months=v_months for share;
 v_start:=coalesce((select due from members where id=v_m),v_r.joined);
 v_due:=(v_start+make_interval(months=>v_months))::date;
 if v_d>current_date or v_d<(v_r.created at time zone 'Asia/Kolkata')::date or (p->>'amount')::numeric is distinct from v_amount or (p->>'starts')::date is distinct from v_start or (p->>'qr') is distinct from (select qr from branches where id=v_b) then raise exception 'Check the payment date or reload to review updated fees.';end if;
 insert into payments(member,months,amount,reference,proof,paid,starts,ends,due) values(v_m,v_months,v_amount,upper(trim(p->>'reference')),asset(p->>'proof','proof'),v_d,v_start,v_due-1,v_due);
 perform ping(v_owner,'Fees',concat(v_person,' · Verify ₹',v_amount,' · ',v_name));
 elsif op='verify' and v_coach and v_r.status in ('Accepted','Active') and v_status in ('Approved','Rejected') then
 select * into strict v_pay from payments where id=v_id and member=v_m and status='Pending' for update;
 if v_status='Approved' then
 if (p->>'amount')::numeric is distinct from v_pay.amount then raise exception 'Verified amount must match payment.';end if;
 insert into transactions values(v_id,v_u,now());
 insert into members(id,due,plan) values(v_m,v_pay.due,v_pay.months) on conflict(id) do update set due=excluded.due,plan=excluded.plan;
 insert into assignments values(v_m,v_pay.starts,v_r.slot) on conflict do nothing;
 update requests set status='Active' where id=v_m;
 else perform required(v_reason,1000);end if;
 update payments set status=v_status,reviewed=now(),reason=v_reason where id=v_id;
 perform ping(v_r.player,'Fees',concat(v_name,' · Payment ',v_status,' ',v_reason));

 elsif op='holiday' and v_coach then
 if p->>'mode'='restore' then
 delete from holidays where branch=v_b and day=v_d;
 if not found then raise exception 'No special holiday.';end if;
 else
 if not working(v_b,v_d) or exists(select from attendance a join requests r on r.id=a.member where r.branch=v_b and a.day=v_d) or exists(select from reports a join requests r on r.id=a.member where r.branch=v_b and a.day=v_d) then raise exception 'Choose a working day without attendance or performance records.';end if;
 insert into holidays values(v_b,v_d,coalesce(nullif(v_reason,''),'Holiday'));
 end if;
 insert into alerts(recipient,category,message) select player,'Calendar',concat(v_name,' · ',v_d,case when p->>'mode'='restore' then ' · Training restored' else ' · Holiday '||coalesce(v_reason,'') end) from requests where branch=v_b and status='Active' and joined<=v_d;
 elsif op='mark' and v_coach and v_m is null then
 if v_d>current_date or not working(v_b,v_d) then raise exception 'Choose a past or current class day.';end if;
 for j in select * from jsonb_array_elements(p->'marks') loop
 select * into strict v_r from requests where branch=v_b and id=(j->>'member')::uuid and status in ('Active','Removed') and joined<=v_d and (closed is null or closed>v_d) for update;
 select * into strict v_slot from slots where id=session_slot(v_r.id,v_d);
 select mark into v_old from attendance where member=v_r.id and day=v_d;
 insert into attendance values(v_r.id,v_d,v_slot.id,j->>'mark') on conflict(member,day) do update set mark=excluded.mark;
 if v_old is distinct from j->>'mark' and (v_old is not null or j->>'mark'='Absent') then
 perform ping(v_r.player,'Attendance',concat(v_name,case when v_old is null then ' · You were marked ' else ' · Attendance corrected to ' end,j->>'mark',' on ',to_char(v_d,'FMDay, DD FMMonth YYYY'),' at ',to_char(v_slot.starts,'HH12:MI AM')));
 end if;
 end loop;
 elsif op='report' and not v_coach and v_r.status='Active' then
 select * into strict v_slot from slots where id=session_slot(v_m,v_d);
 if v_d+v_slot.ends>localtimestamp or not working(v_b,v_d) or v_d<v_r.joined or exists(select from attendance where member=v_m and day=v_d and mark='Absent') then raise exception 'Submit after a completed training session.';end if;
 insert into reports(member,day,slot,stats,notes) values(v_m,v_d,v_slot.id,check_stats(p->'stats'),left(p->>'notes',1500))
 on conflict(member,day) do update set stats=excluded.stats,notes=excluded.notes,status='Pending',feedback=null where reports.status='Rejected';
 if not found then raise exception 'Already submitted.';end if;
 perform ping(v_owner,'Performance',v_person||' submitted a report for '||v_d);
 elsif op='review' and v_coach and v_status in ('Approved','Rejected') then
 if v_status='Rejected' then perform required(v_reason,1000);end if;
 v_stats:=check_stats(p->'stats');
 update reports set status=v_status,feedback=v_reason,stats=case when v_status='Approved' then v_stats else stats end where member=v_m and id=v_id and status='Pending';
 if not found then raise exception 'Report unavailable.';end if;
 if v_status='Approved' then insert into results(report,stats) values(v_id,v_stats);end if;
 perform ping(v_r.player,'Performance',concat(v_name,' · Report ',v_status,' · ',v_reason));
 elsif op='leave' and not v_coach and v_r.status='Active' and v_d>=greatest(current_date,v_r.joined) and working(v_b,v_d) then
 insert into leaves(member,day,reason) values(v_m,v_d,required(v_reason,1000));
 perform ping(v_owner,'Leave',v_person||' requested leave for '||v_d);
 elsif op='decide' and v_coach and v_status in ('Approved','Rejected') then
 update leaves set status=v_status where member=v_m and id=v_id and status='Pending' returning day into strict v_d;
 perform ping(v_r.player,'Leave',concat(v_name,' · Leave ',v_status,' · ',v_d));
 else raise exception 'Action unavailable. Check dates, role and current status.';end if;
 return snapshot();
end$$;
create function public.academy_action(op text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.academy_action(op,p) $$;
revoke all on all functions in schema academy from public,anon,authenticated;
revoke all on function private.academy_action(text,jsonb),public.academy_action(text,jsonb) from public,anon;
grant execute on function private.academy_action(text,jsonb),public.academy_action(text,jsonb) to authenticated;

create index academy_due on academy.members(due);
create index academy_outbox on academy.posts(scheduled) where delivered is null;
create index academy_log on academy.activity(owner,id desc);
create index academy_work on academy.slots(branch) where listed;
grant usage on schema private to authenticated;

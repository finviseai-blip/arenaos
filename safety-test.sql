begin;
do $test$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); r jsonb; s uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(a,a||'@example.invalid'),(b,b||'@example.invalid');
 insert into public.trials(id,host_id,title,team,venue,trial_date,deadline,details) values(t,a,'test','team','test',current_date+7,current_date+6,'test');
 insert into academy.schools(id,owner,name,sport,contact) values(s,a,'Test','football','test');
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.safety('accept','{"account":"personal","version":"safety-1"}');
 perform private.academy_action('role','{"role":"Player"}');
 perform private.academy_action('unread','{}');
 perform private.selection_directory('',null);
 r:=public.safety('report',jsonb_build_object('kind','trial','id',t,'category','Child safety'));
 perform public.safety('report',jsonb_build_object('kind','academy','id',s,'category','Spam or other','target','member'));
 perform public.safety('protect','{}');
 if exists(select from jsonb_array_elements(private.selection_directory(b::text,null)) x where x->>'id'=b::text) then raise exception 'Directory failed';end if;
 perform public.safety('hide',jsonb_build_object('kind','trial','id',t));
 if private.safety_visible(a,'trial',t) then raise exception 'hide failed';end if;
 perform public.safety('restore',jsonb_build_object('kind','trial','id',t));
 perform public.safety('block',jsonb_build_object('kind','trial','id',t));
 if private.safety_visible(a,'trial',t) or private.safety_can_talk(a,b) or exists(select from jsonb_array_elements(academy.snapshot()->'schools') x where x->>'id'=s::text) then raise exception 'block failed';end if;
 perform public.safety('restore',jsonb_build_object('kind','member','id',a));
 if not private.safety_visible(a,'trial',t) then raise exception 'restore failed';end if;
 perform private.review_safety((select id from private.safety_reports where reporter=b and kind='trial'),'Content removed');
 if private.safety_visible(a,'trial',t) then raise exception 'review failed';end if;
 perform private.review_safety((select id from private.safety_reports where reporter=b and kind='member'),'Member restricted');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.safety('accept','{"account":"personal","version":"safety-1"}');
 begin
 update public.trials set details='updated' where id=t;
 raise exception 'restriction failed';
 exception when raise_exception then if sqlerrm not like 'Publishing restricted%' then raise;end if;end;
end $test$;
select 'passed' as tests;rollback;

alter table public.profiles add column selection_email text check(length(selection_email)<=254 and selection_email ~ '^[^ @]+@[^ @]+[.][^ @]+$');
grant update(selection_email) on public.profiles to authenticated;

create or replace function private.selection_search(term text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(h),'[]'::jsonb) from (
 select id,full_name,case when share_selection_contact or id=auth.uid() then coalesce(selection_email,email)
 when lower(email)=lower(trim(term)) then email end email,
 case when share_selection_contact or id=auth.uid() then phone end phone
 from public.profiles where auth.uid() is not null and length(trim(term)) between 2 and 254
 and (strpos(lower(full_name),lower(trim(term)))>0 or lower(email)=lower(trim(term)) or
 (share_selection_contact and strpos(lower(coalesce(selection_email,email)),lower(trim(term)))>0) or starts_with(id::text,lower(trim(term))))
 order by (lower(email)=lower(trim(term))) desc,full_name,id limit 25) h
$$;

create function private.correct_letter_contact(letter_id uuid, expected int, mail text, mobile_number text)
returns int language plpgsql security definer set search_path='' as $$
declare batch uuid; v int;
begin
 select batch_id into batch from public.selection_letters where id=letter_id and recipient=auth.uid();
 if batch is null then raise exception 'Letter unavailable.'; end if;
 update public.selection_batches set revision=revision+1 where id=batch;
 update public.selection_letters set contact_email=trim(mail),mobile=trim(mobile_number),version=version+1
 where id=letter_id and recipient=auth.uid() and version=expected returning version into v;
 if not found then raise exception 'Letter changed. Reload and try again.'; end if;
 return v;
end $$;
create function public.correct_letter_contact(letter_id uuid, expected int, mail text, mobile_number text)
returns int language sql security invoker set search_path='' as $$select private.correct_letter_contact(letter_id,expected,mail,mobile_number)$$;
revoke all on function private.correct_letter_contact(uuid,int,text,text), public.correct_letter_contact(uuid,int,text,text) from public,anon;
grant execute on function private.correct_letter_contact(uuid,int,text,text), public.correct_letter_contact(uuid,int,text,text) to authenticated;

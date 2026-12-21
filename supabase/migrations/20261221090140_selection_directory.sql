create index if not exists profiles_directory_order on public.profiles(lower(trim(full_name)),id);

create function private.selection_directory(term text, after_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with cursor_row as (
  select lower(trim(full_name)) as label,id from public.profiles where id=after_id
 )
 select coalesce(jsonb_agg(p order by lower(trim(p.full_name)),p.id),'[]'::jsonb)
 from (
  select id,full_name from public.profiles
  where auth.uid() is not null and length(trim(term))<=254
    and (after_id is null or (lower(trim(full_name)),id)>(select label,id from cursor_row))
    and (trim(term)='' or strpos(lower(full_name),lower(trim(term)))>0
         or lower(email)=lower(trim(term)) or starts_with(id::text,lower(trim(term))))
  order by lower(trim(full_name)),id limit 25
 ) p
$$;

create function public.selection_directory(term text, after_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select private.selection_directory(term,after_id)
$$;
revoke all on function private.selection_directory(text,uuid),public.selection_directory(text,uuid) from public,anon;
grant execute on function private.selection_directory(text,uuid),public.selection_directory(text,uuid) to authenticated;

create or replace function private.withdraw_selection(letter_id uuid, expected int, whole boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 select b.id into target from public.selection_batches b join public.selection_letters l on l.batch_id=b.id
 where b.host_id=auth.uid() and l.id=letter_id and b.revision=expected for update of b;
 if not found then raise exception 'List changed or unavailable. Refresh and try again.'; end if;
 perform 1 from public.selection_letters where batch_id=target for update;
 if whole is not true and exists(select from public.selection_letters where batch_id=target and id=letter_id and (ever_accepted or status='Accepted')) then raise exception 'Accepted players cannot be removed individually.'; end if;
 delete from public.selection_letters where batch_id=target and (whole or id=letter_id);
 if not exists(select from public.selection_letters where batch_id=target) then
  delete from public.selection_batches where id=target;
  return true;
 end if;
 update public.selection_batches set revision=revision+1,updated_at=clock_timestamp() where id=target;
 return false;
end $$;

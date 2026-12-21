create function private.reject_selection_payment(letter_id uuid,expected int)
returns text language plpgsql security definer set search_path='' as $$
begin
 update public.selection_letters set status='Rejected',version=version+1
 where id=letter_id and host_id=auth.uid() and status='Verifying' and version=expected;
 if not found then raise exception 'Only the host can reject a current payment submission. Refresh the list.'; end if;
 return 'Rejected';
end $$;
create function public.reject_selection_payment(letter_id uuid,expected int)
returns text language sql security invoker set search_path='' as $$
 select private.reject_selection_payment(letter_id,expected)
$$;
revoke all on function private.reject_selection_payment(uuid,int),public.reject_selection_payment(uuid,int) from public,anon;
grant execute on function private.reject_selection_payment(uuid,int),public.reject_selection_payment(uuid,int) to authenticated;

-- A newly issued revision must not inherit a rejected payment claim.
create function private.reset_rejected_payer() returns trigger language plpgsql set search_path='' as $$
begin
 new.payer_name:=null;
 return new;
end $$;
revoke all on function private.reset_rejected_payer() from public,anon,authenticated;
create trigger reset_rejected_payer before update of status on public.selection_letters
 for each row when (new.status='Pending' and old.status='Rejected') execute function private.reset_rejected_payer();
create index selection_payment_inbox on public.selection_letters(host_id) where status='Verifying';

-- Apply once Express uses respond_letter. Only the new function may submit paid responses.
revoke execute on function public.answer_selection(uuid,int,text,text,text,text),private.answer_selection(uuid,int,text,text,text,text) from public,anon,authenticated;
notify pgrst, 'reload schema';

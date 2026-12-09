-- Closes what waited for a person once it is done: the row goes, and the trail keeps the history. Returns whether a
-- row was open. A person closes only for their own firm.
create or replace function private.attention_close(p_kind text, p_org uuid, p_subject_type text, p_subject_id text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'attention_other_firm' using errcode = '42501';
  end if;
  delete from ops.attention
  where org_id = p_org and kind = p_kind and subject_type = p_subject_type and subject_id = p_subject_id;
  return found;
end
$$;

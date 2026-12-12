-- A person of the firm removes a ready answer of the firm (parity AT-056), at aal2. Returns whether it existed.
create or replace function api.quick_reply_remove(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  delete from msg.quick_replies q where q.id = p_id and q.org_id = firm;
  if not found then
    return false;
  end if;
  perform private.record_audit('msg.quick_reply_removed', firm, 'quick_reply', p_id::text, '{}'::jsonb);
  return true;
end
$$;

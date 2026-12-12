-- The client's browser says the bytes of an audio reached its address (parity CA-073): the worker measures them and
-- OneJur transcribes it. Only an account of this link, while it is being sent; a second call answers its state.
create or replace function api.link_account_finish(p_token text, p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  x cases.accounts;
begin
  select * into x from cases.accounts a where a.file_id = p_file and a.link_id = s.id for update;
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if x.state <> 'sending' then
    return x.state;
  end if;
  return private.account_sent(x.id);
end
$$;

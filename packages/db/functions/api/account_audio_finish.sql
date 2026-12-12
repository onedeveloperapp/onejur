-- The bytes of an audio a person of the firm sent reached their address (parity CA-030): the worker measures them and
-- OneJur transcribes it. Only an account of the person's firm while it is being sent; a second call answers its state.
create or replace function api.account_audio_finish(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x cases.accounts;
begin
  select * into x from cases.accounts a where a.file_id = p_file and a.org_id = private.firm() for update;
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  perform private.account_case_writer(x.case_id);
  if x.state <> 'sending' then
    return x.state;
  end if;
  return private.account_sent(x.id);
end
$$;

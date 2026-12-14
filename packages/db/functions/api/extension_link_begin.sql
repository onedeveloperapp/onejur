-- A lawyer, at aal2, asks to link their browser extension (parity TB-098): the code OneJur shows them, kept ten minutes
-- as its SHA-256 alone; a code asked before and never typed is forgotten. Returns when it ends.
create or replace function api.extension_link_begin(p_code_hash text) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  v_until timestamptz := now() + interval '10 minutes';
begin
  if p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'code_invalid' using errcode = '22023';
  end if;
  delete from filing.extension_links where user_id = auth.uid() and linked_at is null;
  insert into filing.extension_links (org_id, user_id, code_hash, code_expires_at)
  values (firm, auth.uid(), p_code_hash, v_until);
  perform private.record_audit('filing.extension_code', firm, 'person', auth.uid()::text, '{}'::jsonb);
  return v_until;
end
$$;

-- A person of the firm asks OneJur to read an open request to sign again at its provider now (parity CA-050), as a
-- webhook would. With the second factor. Returns asked; raises signature_not_found or signature_not_open.
create or replace function api.signature_refresh(p_envelope uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  e docs.signature_envelopes;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.org_id = v_firm;
  if not found then
    raise exception 'signature_not_found' using errcode = 'P0002';
  end if;
  if e.state <> 'open' then
    raise exception 'signature_not_open' using errcode = '22023';
  end if;
  perform private.enqueue('docs.signature_sync', e.id::text, e.org_id);
  perform private.record_audit('docs.signature_refreshed', e.org_id, 'signature_envelope', e.id::text, '{}'::jsonb);
  return 'asked';
end
$$;

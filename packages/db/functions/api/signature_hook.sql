-- A signature platform's webhook, once the route checked its secret (parity CA-050): the envelope is read again from
-- the platform (docs.signature_sync), never decided by what the delivery said. Answers whether the reading was asked:
-- false for an envelope that is not open at that platform.
create or replace function api.signature_hook(p_method text, p_envelope uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  select * into e from docs.signature_envelopes x
  where x.id = p_envelope and x.method = p_method and p_method in ('zapsign', 'd4sign') and x.state = 'open';
  if not found then
    return false;
  end if;
  perform private.enqueue('docs.signature_sync', e.id::text, e.org_id);
  return true;
end
$$;

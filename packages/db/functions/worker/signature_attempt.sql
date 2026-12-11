-- The moment docs.signature_open is about to send an envelope to its provider, marked in a transaction of its own
-- before the call (parity CA-049): true the first time; a later try that finds it marked (the call may have reached
-- the provider before the try died) answers false and leaves the envelope uncertain, never sent twice.
create or replace function worker.signature_attempt(p_envelope uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'reserved' for update;
  if not found then
    return false;
  end if;
  if e.attempted_at is not null then
    perform worker.signature_not_opened(e.id, 'uncertain', null);
    return false;
  end if;
  update docs.signature_envelopes set attempted_at = now() where id = e.id;
  return true;
end
$$;

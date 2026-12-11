-- An attempt given back (parity CA-050): the provider said, in a refusal, that the account's limit of calls was reached,
-- so nothing of the envelope stayed there (D4Sign cancels a half made one) and a later try may send it again.
create or replace function worker.signature_attempt_back(p_envelope uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update docs.signature_envelopes set attempted_at = null where id = p_envelope and state = 'reserved';
  return found;
end
$$;

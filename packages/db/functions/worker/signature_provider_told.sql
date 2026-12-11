-- The provider told that a cancelled envelope ended (parity CA-049): its signing addresses no longer work there.
-- Answers told, or gone for one not cancelled or told already.
create or replace function worker.signature_provider_told(p_envelope uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update docs.signature_envelopes set provider_told_at = now()
  where id = p_envelope and state = 'cancelled' and provider_id is not null and provider_told_at is null;
  return case when found then 'told' else 'gone' end;
end
$$;

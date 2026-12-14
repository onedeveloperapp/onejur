-- The registrations whose reading of the DJEN stopped (parity TB-015a, TB-023): what the court says to the firm may
-- not be arriving, a risk to its deadlines.
create or replace function private.attention_djen_failed() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select r.org_id, 'bar_registration', r.registration_id::text, null::uuid, null::uuid, null::timestamptz,
         null::timestamptz, null::timestamptz, jsonb_build_object('code', r.last_code), null::core.firm_function[]
  from lawsuits.djen_reads r
  where r.failed_at is not null
$$;

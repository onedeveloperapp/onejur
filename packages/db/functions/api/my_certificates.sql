-- The reader's certificates by system, as they said them (parity TB-077): never the certificate itself.
create or replace function api.my_certificates() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('system', c.system, 'kind', c.kind, 'issuer', c.issuer,
                                               'valid_until', c.valid_until, 'checks', to_jsonb(c.checks),
                                               'station_checked_at', c.station_checked_at) order by c.system),
                  '[]'::jsonb)
  from filing.certificate_inventory c
  where c.org_id = private.firm() and c.user_id = auth.uid()
$$;

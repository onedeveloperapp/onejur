-- A lawyer's certificate that ends within thirty days, or already ended (parity TB-077): told to that lawyer.
create or replace function private.attention_certificate_expiry() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select c.org_id, 'certificate', c.user_id::text || ':' || c.system, null::uuid, c.user_id,
         c.valid_until::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('system', c.system, 'valid_until', c.valid_until), null::core.firm_function[]
  from filing.certificate_inventory c
  where c.valid_until is not null and c.valid_until <= private.brasilia_today() + 30
$$;

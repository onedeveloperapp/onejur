-- The packages whose files wait for a lawyer to ask OneJur to sign them (parity TB-113): where the firm keeps the
-- signature a person's, for the first lawyer of the lawsuit with a live cloud signature (the others are asked to
-- authorize OneJur by filing.cloud_signature_missing).
create or replace function private.attention_sign_waits() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select k.org_id, 'package', k.id::text, k.case_id, s.user_id, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from filing.packages k
  join lateral (
    select w.user_id from lawsuits.lawyers w
    join core.connections c on c.org_id = k.org_id and c.owner_id = w.user_id and c.custody = 'cloud_signature'
      and c.status = 'connected' and (c.expires_at is null or c.expires_at > now() + interval '5 minutes')
    where w.lawsuit_id = k.lawsuit_id
    order by w.position limit 1) s on true
  where k.status = 'built' and private.package_needs_signing(k.id) and not private.package_sign_allowed(k.id)
$$;

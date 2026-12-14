-- The lawyers asked to authorize OneJur at their PSC (parity TB-075): a lawyer of a lawsuit whose package waits for its
-- files signed, where the court takes each file signed, with no live cloud signature of theirs; once per lawyer.
create or replace function private.attention_cloud_signature_missing() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select distinct on (k.org_id, w.user_id)
         k.org_id, 'person', w.user_id::text, k.case_id, w.user_id, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from filing.packages k
  join lawsuits.lawyers w on w.lawsuit_id = k.lawsuit_id
  where k.status = 'built' and private.package_needs_signing(k.id)
    and not exists (select 1 from core.connections c where c.org_id = k.org_id and c.owner_id = w.user_id
                    and c.custody = 'cloud_signature' and c.status = 'connected'
                    and (c.expires_at is null or c.expires_at > now() + interval '24 hours'))
  order by k.org_id, w.user_id, w.position
$$;

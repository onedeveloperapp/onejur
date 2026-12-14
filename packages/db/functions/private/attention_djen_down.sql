-- The DJEN stopped answering (parity TB-015): told to every firm that reads it, once no look in the hours of the setting
-- found it answering; closed when it answers again.
create or replace function private.attention_djen_down() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select r.org_id, 'djen', 'djen', null::uuid, null::uuid, null::timestamptz, null::timestamptz, null::timestamptz,
         '{}'::jsonb, null::core.firm_function[]
  from (select distinct d.org_id from lawsuits.djen_reads d) r
  where not exists (select 1 from ops.djen_probes p
                    where p.ok and p.at > now() - make_interval(
                      hours => coalesce(((select private.knobs()) ->> 'djen_down_hours')::int, 3)))
    and (select count(*) from ops.djen_probes p
         where p.at > now() - make_interval(hours => coalesce(((select private.knobs()) ->> 'djen_down_hours')::int, 3)))
        >= 2
$$;

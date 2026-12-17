-- The predicate of site.dominio_entrada (the hourly check of attention), from the Site's one source (private.site_due).
create or replace function private.attention_site_domain_entry() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, d.subject_type, d.subject_id, null::uuid, d.for_user, null::timestamptz, null::timestamptz,
         null::timestamptz, d.detail, null::core.firm_function[]
  from private.site_due(null) d
  where d.kind = 'site.dominio_entrada'
$$;

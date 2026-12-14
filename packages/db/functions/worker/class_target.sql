-- What proposing a lawsuit's class and subject reads (parity TB-019): the area of its case, the type of case, the
-- justice and the kind of lawsuit, and its court; for a lawsuit of an area with no class confirmed nor proposed.
create or replace function worker.class_target(p_lawsuit uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', l.org_id,
    'area', (select a.name from core.firm_areas a where a.id = c.area_id), 'tipo_de_caso', c.case_type,
    'justica', case when l.court ~ '^TRT' then 'trabalho' when l.court ~ '^TRF' then 'federal' else 'estadual' end,
    'tipo_de_processo', coalesce(l.kind, 'juizado'), 'tribunal', l.court)
  from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id
  where l.id = p_lawsuit and l.status = 'planned' and c.area_id is not null and l.class_confirmed_at is null
    and l.class_name is null
$$;

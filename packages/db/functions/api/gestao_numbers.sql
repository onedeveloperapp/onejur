-- The one set behind the firm's numbers (parity TR-051; docs/PLANO.md 4.3: grouped on the server, which reads this set
-- and runs the numbers' rules), for who reads them (a sócio, a lawyer, the controladoria, or who decides for a firm
-- with no sócio) at aal2: each lawsuit the firm filed, with its area, court, comarca, unit, kind and lawyers; what its
-- court decided (the latest judgment not corrected, its day as the court published it, whether a person registered
-- or confirmed it, its value per claimant and what it decided of each claim), a settlement and its value, the judgment
-- become final, the first money received, whether its case ended, and how many of its facts OneJur read and nobody
-- checked. The test cases count only while the firm has no real case, or when asked (TR-055). At most 5,000, the
-- latest filed first. Null for anybody else: the page says the numbers are not theirs.
create or replace function api.gestao_numbers(p_tests boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (
    select private.firm() as id, private.gestao_has_real_case(private.firm()) as has_real
  ),
  tests as (
    select f.id, f.has_real, coalesce(p_tests, false) or not f.has_real as counted from firm f
  ),
  facts as (
    select f.id, f.lawsuit_id, f.kind, f.result, f.cents, f.per_claimant, f.claims, f.by_platform, f.confirmed_by,
           f.received_on, f.created_at,
           coalesce(p.available_on, (f.created_at at time zone 'America/Sao_Paulo')::date) as day
    from lawsuits.facts f
    left join lawsuits.publications p on p.id = f.publication_id
    where f.org_id = (select id from firm) and f.status <> 'corrected'
  ),
  rows as (
    select l.id, l.filed_on, c.id as case_id, c.number, c.is_test, c.area_id, a.name as area, l.cnj, l.court,
           nullif(btrim(coalesce(l.comarca, '')), '') as comarca, nullif(btrim(coalesce(l.unit, '')), '') as unit,
           coalesce(l.kind, '') as kind, c.opened_at, c.stage,
           (select count(*)::int from lawsuits.claimants x where x.lawsuit_id = l.id) as claimants
    from lawsuits.lawsuits l
    join cases.cases c on c.id = l.case_id
    left join core.firm_areas a on a.id = c.area_id
    cross join tests t
    where l.org_id = t.id and l.filed_on is not null and l.status <> 'planned' and (t.counted or not c.is_test)
    order by l.filed_on desc, l.id
    limit 5000
  )
  select case when (select id from firm) is null or not private.gestao_reads_numbers() then null else
    jsonb_build_object(
      'tests_counted', (select counted from tests),
      'has_real', (select has_real from tests),
      'test_cases', (select count(*)::int from cases.cases c where c.org_id = (select id from firm) and c.is_test),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', r.id, 'case_id', r.case_id, 'case_number', r.number, 'cnj', r.cnj, 'area_id', r.area_id,
            'area', r.area, 'court', r.court, 'comarca', r.comarca, 'unit', r.unit, 'kind', r.kind,
            'is_test', r.is_test, 'filed_on', r.filed_on::text,
            'opened_on', ((r.opened_at at time zone 'America/Sao_Paulo')::date)::text,
            'result', j.result, 'judged_on', j.day::text, 'judged_checked', coalesce(j.checked, false),
            'value_cents', j.per_claimant_cents, 'claims', coalesce(j.claims, '[]'::jsonb),
            'settled', s.id is not null, 'settled_cents', s.cents,
            'final', exists (select 1 from facts f where f.lawsuit_id = r.id and f.kind = 'transito'),
            'paid_on', (select min(f.received_on)::text from facts f
                        where f.lawsuit_id = r.id and f.kind = 'alvara' and f.received_on is not null),
            'closed', r.stage in ('closed', 'refused'),
            'claimants', r.claimants,
            'unchecked', (select count(*)::int from facts f
                          where f.lawsuit_id = r.id and f.by_platform and f.confirmed_by is null),
            'lawyers', coalesce((select jsonb_agg(p.display_name order by w.position, p.display_name)
                                 from lawsuits.lawyers w join core.profiles p on p.id = w.user_id
                                 where w.lawsuit_id = r.id and p.display_name is not null), '[]'::jsonb))
          order by r.filed_on desc, r.id)
        from rows r
        left join lateral (
          select f.result, f.day, f.claims,
                 (not f.by_platform or f.confirmed_by is not null) as checked,
                 case when f.cents is null then null
                      when f.per_claimant then f.cents
                      else f.cents / greatest(r.claimants, 1) end as per_claimant_cents
          from facts f
          where f.lawsuit_id = r.id and f.kind = 'sentenca'
          order by f.day desc, f.created_at desc
          limit 1
        ) j on true
        left join lateral (
          select f.id, f.cents from facts f
          where f.lawsuit_id = r.id and f.kind = 'acordo'
          order by f.day desc, f.created_at desc
          limit 1
        ) s on true), '[]'::jsonb)
    ) end
$$;

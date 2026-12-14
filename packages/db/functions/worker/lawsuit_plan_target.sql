-- What OneJur plans a case's lawsuit from (parity TB-016): whether it already has one, its claimants as the record
-- holds them (birth, city and state), the minimum wage in force and the small-claims ceiling, the state courts, the
-- comarcas of the claimants' states as the courts' tables write them, the firm's signers (with where each is registered
-- and the causes of the year already theirs in each state) and whether the firm lets
-- OneJur plan alone (create_lawsuits). Null for a case that is gone or closed.
create or replace function worker.lawsuit_plan_target(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'has_lawsuit', exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id),
    'mode', (select m.mode from private.autonomy_mode(c.org_id, 'create_lawsuits') m),
    'claimants', coalesce((
      select jsonb_agg(jsonb_build_object('partyId', p.id, 'birthDate', pe.birth_date, 'city', pe.city, 'uf', pe.uf,
                                          'claimCents', null) order by p.position, p.added_at)
      from cases.parties p join core.people pe on pe.id = p.person_id
      where p.case_id = c.id and p.role = 'author'), '[]'::jsonb),
    'minimum_wage_cents', (select w.cents from ref.minimum_wages w where w.valid_from <= current_date
                           order by w.valid_from desc limit 1),
    'ceiling', coalesce((select (s.value #>> '{}')::numeric from ref.settings s
                         where s.key = 'small_claims_minimum_wages'), 40),
    'courts', coalesce((select jsonb_agg(jsonb_build_object('acronym', r.acronym, 'uf', r.uf))
                        from ref.courts r where r.justice = 'estadual'), '[]'::jsonb),
    'comarcas', coalesce((
      select jsonb_agg(jsonb_build_object('court', k.court, 'comarca', k.comarca, 'municipality', k.municipality))
      from ref.comarcas k join ref.courts r on r.acronym = k.court
      where r.uf in (select pe.uf from cases.parties p join core.people pe on pe.id = p.person_id
                     where p.case_id = c.id and p.role = 'author')), '[]'::jsonb),
    -- Each signer with the states where they are registered at the bar and, per state, the causes of the year already
    -- theirs there: the lawsuits filed this year and the planned ones of live cases they sign (TB-020a).
    'signers', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.user_id,
        'ufs', coalesce((select jsonb_agg(b.uf) from core.bar_registrations b where b.user_id = s.user_id), '[]'::jsonb),
        'causes', coalesce((select jsonb_object_agg(x.uf, x.n) from (
            select r.uf, count(*)::int as n
            from lawsuits.lawyers w
            join lawsuits.lawsuits l on l.id = w.lawsuit_id
            join cases.cases k on k.id = l.case_id
            join ref.courts r on r.acronym = l.court
            where w.user_id = s.user_id and r.uf is not null
              and ((l.status = 'filed' and extract(year from coalesce(l.filed_on, l.created_at::date))
                                           = extract(year from private.brasilia_today()))
                   or (l.status = 'planned' and k.stage not in ('closed', 'refused')))
            group by r.uf) x), '{}'::jsonb))
        order by s.chosen_at)
      from core.firm_signers s where s.org_id = c.org_id), '[]'::jsonb))
  from cases.cases c
  where c.id = p_case and c.stage not in ('closed', 'refused')
$$;

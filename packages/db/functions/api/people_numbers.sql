-- Who the firm serves (parity MK-021: "Quem o escritório atende", after the list of Pessoas), for any person of the firm
-- at aal2: the same people counted eight ways, each a tile with its few largest parts. With no area, every person of
-- the firm, their areas and their states; with one of the firm's areas (a module's only where the firm has it, since
-- only then is it one of its areas), only who has a case there, counted by that area's cases, and its kinds of case in
-- place of the areas. The standing is the list's own rule (`private.people_view_ok`): with no area, its three numbers
-- are the menu's views. An area the firm does not have reads as none.
--
-- Each dimension is {items: its three largest parts, distinct: how many parts it has, whole: the sum of every part},
-- so a tile says "e mais N" and draws each part as a share of the whole:
--   channels    the channel kept on each of their cases (MK-036's), an agency a referral outside a module's area;
--   ages        a minor (by the birth date in Brasília's day, or a claimant a guardian represents), else a band;
--   areas       the areas of their cases, with no area chosen;
--   case_types  the kinds of their cases in the chosen area, named by its latest published script;
--   outcomes    what their lawsuits came to: a judgment's result or a settlement, a fact corrected left out;
--   cities      their city with its state; ufs their state; professions their profession.
drop function if exists api.people_numbers(uuid);
create or replace function api.people_numbers(p_area uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with me as (
    select m.org_id from core.memberships m
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
  ),
  areas as (
    select a.id, a.name, l.module_key is null as own
    from me join core.firm_areas a on a.org_id = me.org_id and a.removed_at is null
    left join ref.law_areas l on l.key = a.law_area
  ),
  chosen as (select a.* from areas a where a.id = p_area),
  their_cases as (
    select x.person_id, c.id as case_id, c.area_id, c.case_type, c.stage, c.channel
    from me
    join cases.parties x on x.org_id = me.org_id
    join cases.cases c on c.id = x.case_id and c.org_id = me.org_id
    where not exists (select 1 from chosen) or c.area_id = (select id from chosen)
  ),
  people as (
    select p.id, p.birth_date, p.marketing_off_at is not null as marketing_off,
           nullif(btrim(coalesce(p.city, '')), '') as city, p.uf,
           nullif(btrim(coalesce(p.profession, '')), '') as profession,
           (select count(distinct t.case_id)::int from their_cases t
            where t.person_id = p.id and t.stage not in ('closed', 'refused')) as open,
           (p.birth_date is not null and p.birth_date > (private.brasilia_today() - interval '18 years')::date)
             or exists (select 1 from cases.parties x join cases.parties g on g.guardian_of = x.id
                        where x.person_id = p.id and x.org_id = p.org_id) as minor
    from me join core.people p on p.org_id = me.org_id
    where not exists (select 1 from chosen) or exists (select 1 from their_cases t where t.person_id = p.id)
  ),
  facts as (
    select 'channel' as dim,
           case when t.channel = 'agency' and coalesce((select own from chosen), true) then 'referral'
                else t.channel end as key, null::text as name, t.person_id
    from their_cases t where t.channel is not null
    union
    select 'age', case when p.minor then 'minor'
                       when p.birth_date is null then 'unknown'
                       else (select case when y < 30 then '18_29' when y < 40 then '30_39' when y < 50 then '40_49'
                                         when y < 60 then '50_59' else '60' end
                             from (select extract(year from age(private.brasilia_today(), p.birth_date))::int as y) a)
                  end, null, p.id
    from people p
    union
    select 'area', t.area_id::text, (select a.name from areas a where a.id = t.area_id), t.person_id
    from their_cases t where not exists (select 1 from chosen) and t.area_id in (select id from areas)
    union
    select 'case_type', t.case_type,
           coalesce((select x ->> 'name' from jsonb_array_elements(private.gestao_area_types(t.area_id)) x
                     where x ->> 'key' = t.case_type limit 1), t.case_type), t.person_id
    from their_cases t where exists (select 1 from chosen) and t.case_type is not null
    union
    select 'outcome', coalesce(l.result, l.kind), null, t.person_id
    from their_cases t join lawsuits.facts l on l.case_id = t.case_id
    where l.kind in ('sentenca', 'acordo') and l.status <> 'corrected'
      and coalesce(l.result, l.kind) in ('procedente', 'parcial', 'improcedente', 'acordo')
    union
    select 'city', concat_ws('/', p.city, p.uf), null, p.id from people p where p.city is not null
    union
    select 'uf', p.uf, null, p.id from people p where p.uf is not null
    union
    select 'profession', p.profession, null, p.id from people p where p.profession is not null
  ),
  counted as (
    select f.dim, f.key, max(f.name) as name, count(distinct f.person_id)::int as n,
           row_number() over (partition by f.dim order by count(distinct f.person_id) desc, max(f.name), f.key) as rank
    from facts f where f.person_id in (select id from people)
    group by f.dim, f.key
  ),
  dims as (
    select c.dim, jsonb_build_object(
             'items', coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'name', c.name, 'count', c.n)
                                         order by c.rank) filter (where c.rank <= 3), '[]'::jsonb),
             'distinct', count(*), 'whole', sum(c.n)) as v
    from counted c group by c.dim
  )
  select jsonb_build_object(
    'area', (select jsonb_build_object('id', c.id, 'name', c.name, 'own', c.own) from chosen c),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'own', a.own)
                                        order by not a.own, lower(a.name), a.id) from areas a), '[]'::jsonb),
    'registered', (select count(*) from people),
    'standing', (select jsonb_build_object(
                   'open', count(*) filter (where private.people_view_ok('em-andamento', null, p.open, false,
                                                                         p.marketing_off)),
                   'none', count(*) filter (where private.people_view_ok('sem-caso', null, p.open, false,
                                                                         p.marketing_off)),
                   'marketing_off', count(*) filter (where private.people_view_ok('sem-marketing', null, p.open, false,
                                                                                  p.marketing_off)))
                 from people p),
    'dims', coalesce((select jsonb_object_agg(d.dim, d.v) from dims d), '{}'::jsonb))
  from me
$$;

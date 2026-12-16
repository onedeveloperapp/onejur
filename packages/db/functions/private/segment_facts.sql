-- What a segment's filters read of each person it may take (parity MK-029, MK-031), from their real cases in the area
-- (in every area with none): the adults who did not say no to the firm's marketing (private.segment_base), each with
--   channels    the one channel of the Funil of their cards in the area, and of their cases opened by an ad or an
--               agency; an agency counts as a referral outside a module's area (MK-006); none known is "other";
--   case_types  the kinds of their cases;
--   outcomes    what their lawsuits came to: a judgment's result or a settlement, a fact corrected left out;
--   active      whether a case of theirs is going (neither closed nor refused);
--   areas       the areas of their cases;
--   age         their age in Brasília's day, null with no birth date.
create or replace function private.segment_facts(p_firm uuid, p_area uuid)
returns table (person_id uuid, channels text[], case_types text[], outcomes text[], active boolean, areas uuid[],
               age int)
language sql stable security definer set search_path = ''
as $$
  with module_area as (
    select coalesce((select l.module_key is not null from core.firm_areas a
                     left join ref.law_areas l on l.key = a.law_area
                     where a.id = p_area and a.org_id = p_firm), false) as yes
  ),
  base as (
    select b.person_id from private.segment_base(p_firm, p_area) b where not b.minor and not b.refused
  ),
  their_cases as (
    select distinct x.person_id, c.id as case_id, c.area_id, c.case_type, c.origin, c.stage
    from base b
    join cases.parties x on x.person_id = b.person_id and x.org_id = p_firm
    join cases.cases c on c.id = x.case_id and c.org_id = p_firm
    where not c.is_test and (p_area is null or c.area_id = p_area)
  ),
  their_channels as (
    select f.person_id, f.origin as channel
    from mkt.funnel_cards f join base b on b.person_id = f.person_id
    where f.org_id = p_firm and (p_area is null or f.area_id = p_area)
    union
    select t.person_id, t.origin from their_cases t where t.origin in ('ads', 'agency')
  )
  select b.person_id,
         coalesce((select array_agg(d.channel order by d.channel)
                   from (select distinct case when h.channel = 'agency' and not m.yes then 'referral'
                                              else h.channel end as channel
                         from their_channels h where h.person_id = b.person_id) d), array['other']),
         coalesce((select array_agg(distinct t.case_type order by t.case_type) from their_cases t
                   where t.person_id = b.person_id and t.case_type is not null), '{}'::text[]),
         coalesce((select array_agg(distinct coalesce(l.result, l.kind) order by coalesce(l.result, l.kind))
                   from their_cases t join lawsuits.facts l on l.case_id = t.case_id and l.org_id = p_firm
                   where t.person_id = b.person_id and l.kind in ('sentenca', 'acordo') and l.status <> 'corrected'
                     and coalesce(l.result, l.kind) in ('procedente', 'parcial', 'improcedente', 'acordo')),
                  '{}'::text[]),
         exists (select 1 from their_cases t where t.person_id = b.person_id and t.stage not in ('closed', 'refused')),
         coalesce((select array_agg(distinct t.area_id) from their_cases t
                   where t.person_id = b.person_id and t.area_id is not null), '{}'::uuid[]),
         case when p.birth_date is not null
           then extract(year from age(private.brasilia_today(), p.birth_date))::int end
  from base b
  join core.people p on p.id = b.person_id
  cross join module_area m
$$;

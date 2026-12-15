-- The firm's cases, a page at a time, for a person of the firm at aal2 (parity CA-017, CA-081, CA-083; docs/PLANO.md
-- 4.6: the list is a table on the server): by view (private.case_view_ok, the rule its counts share), by area, by kind
-- of case, and by a search over the case's number, the lawsuit's number, the name and the CPF of who the case is for;
-- the newest first. Each row with the state the rule stored, so the list and the case's top say the same, and the
-- number of its lawsuit when it has one, and whether it is a test case (TR-055: it says "Teste" wherever it is
-- listed). A cut of the control (/controladoria, TR-054) narrows the list by the same match its number counts with
-- (private.gestao_case_cut_ok), so the number opens a list of its size. `total` counts every row of the filter.
drop function if exists api.cases_list(text, uuid, text, int, int);
drop function if exists api.cases_list(text, uuid, text, text, int, int);
create or replace function api.cases_list(p_view text, p_area uuid, p_type text, p_query text, p_page int, p_size int,
  p_cut jsonb default null)
returns table (
  id uuid,
  number int,
  people text,
  area text,
  module_key text,
  case_type text,
  lawsuit text,
  stage text,
  holder text,
  why text,
  stagnant boolean,
  responsible text,
  opened_at timestamptz,
  is_test boolean,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select m.org_id from core.memberships m
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
  ),
  q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select c.id, c.number,
      (select string_agg(p.full_name, ', ' order by x.position, x.added_at)
       from cases.parties x join core.people p on p.id = x.person_id
       where x.case_id = c.id and x.role = 'author') as people,
      a.name as area, c.module_key, c.case_type,
      (select l.cnj from lawsuits.lawsuits l where l.case_id = c.id order by l.created_at limit 1) as lawsuit,
      c.stage, s.holder, s.why,
      coalesce(s.stagnant_after <= now(), false) as stagnant,
      r.display_name as responsible, c.opened_at, c.is_test
    from me
    join cases.cases c on c.org_id = me.org_id
    left join cases.case_state s on s.case_id = c.id
    left join core.firm_areas a on a.id = c.area_id
    left join core.profiles r on r.id = c.responsible_id
    cross join q
    where (p_area is null or c.area_id = p_area)
      and (nullif(p_type, '') is null or c.case_type = p_type)
      and private.case_view_ok(p_view, c.stage, c.origin, c.opened_at, c.stage_since, s.holder, s.stagnant_after,
            case when p_view = 'ajuizados_mes' then
              (select min(l.created_at) from lawsuits.lawsuits l where l.case_id = c.id and l.origin = 'filing') end)
      and (p_cut is null or private.gestao_case_cut_ok(p_cut, c.id, c.is_test, s.step, s.step_since, s.holder))
      and (q.text is null
           or c.number::text = q.digits
           or (char_length(q.digits) >= 9
               and exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id and l.cnj like '%' || q.digits || '%'))
           or exists (select 1 from cases.parties x join core.people p on p.id = x.person_id
                      where x.case_id = c.id
                        and (p.full_name ilike '%' || q.text || '%' or (q.digits is not null and char_length(q.digits) >= 3
                             and p.cpf like '%' || q.digits || '%'))))
  )
  select r.*, count(*) over () from rows r
  order by r.opened_at desc, r.number desc
  limit greatest(1, least(coalesce(p_size, 25), 100))
  offset (greatest(coalesce(p_page, 1), 1) - 1) * greatest(1, least(coalesce(p_size, 25), 100))
$$;

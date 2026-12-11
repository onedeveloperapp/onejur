-- The firm's cases, a page at a time, for a person of the firm at aal2 (parity CA-017, CA-081; docs/PLANO.md 4.6: the
-- list is a table on the server): by view (the open ones; with the firm; with the client; stopped; ended), by area,
-- and by a search over the number, the name and the CPF of who the case is for; the newest first. Each row with the
-- state the rule stored, so the list and the case's top say the same. `total` counts every row of the filter.
drop function if exists api.cases_list(text, uuid, text, int, int);
create or replace function api.cases_list(p_view text, p_area uuid, p_query text, p_page int, p_size int)
returns table (
  id uuid,
  number int,
  people text,
  area text,
  module_key text,
  stage text,
  holder text,
  why text,
  stagnant boolean,
  responsible text,
  opened_at timestamptz,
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
      a.name as area, c.module_key, c.stage, s.holder, s.why,
      coalesce(s.stagnant_after <= now(), false) as stagnant,
      r.display_name as responsible, c.opened_at
    from me
    join cases.cases c on c.org_id = me.org_id
    left join cases.case_state s on s.case_id = c.id
    left join core.firm_areas a on a.id = c.area_id
    left join core.profiles r on r.id = c.responsible_id
    cross join q
    where (p_area is null or c.area_id = p_area)
      and case coalesce(p_view, 'abertos')
            when 'abertos' then c.stage not in ('closed', 'refused')
            when 'escritorio' then c.stage not in ('closed', 'refused') and s.holder = 'firm'
            when 'cliente' then c.stage not in ('closed', 'refused') and s.holder = 'client'
            when 'parados' then c.stage not in ('closed', 'refused') and s.stagnant_after <= now()
            when 'encerrados' then c.stage in ('closed', 'refused')
            else true
          end
      and (q.text is null
           or c.number::text = q.digits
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

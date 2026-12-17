-- The firm's cases, a page at a time, for a person of the firm at aal2 (parity CA-017, CA-081, CA-083; docs/PLANO.md
-- 4.6: the list is a table on the server): by view (private.case_view_ok, the rule its counts share), by area, by kind
-- of case, and by a search over the case's number, the lawsuit's number, the name and the CPF of who the case is for;
-- the newest first. Each row with the state the rule stored (with whom it is and why, its step and since when), so the
-- list and the case's top say the same, and the number of its lawsuit when it has one, and whether it is a test case
-- (TR-055: it says "Teste" wherever it is listed). A cut of the control (/controladoria, TR-054) narrows the list by
-- the same match its number counts with (private.gestao_case_cut_ok), so the number opens a list of its size. A search
-- in the default view looks at every case, the ended ones too, so a client whose case ended is found (each row says
-- where it is); a name matches word by word, in any order, accents and case aside ("Joana Silva" finds "Joana Exemplo
-- da Silva"). `total` counts every row of the filter; a page past the last one gives the last one.
drop function if exists api.cases_list(text, uuid, text, int, int);
drop function if exists api.cases_list(text, uuid, text, text, int, int);
drop function if exists api.cases_list(text, uuid, text, text, int, int, jsonb);
create function api.cases_list(p_view text, p_area uuid, p_type text, p_query text, p_page int, p_size int,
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
  step text,
  step_since timestamptz,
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
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits,
           string_to_array(nullif(private.plain_words(p_query), ''), ' ') as words
  ),
  -- The default view with a search looks at every case.
  v as (
    select case when coalesce(p_view, 'abertos') = 'abertos' and (select text from q) is not null then 'todos'
                else p_view end as view
  ),
  rows as (
    select c.id, c.number,
      (select string_agg(p.full_name, ', ' order by x.position, x.added_at)
       from cases.parties x join core.people p on p.id = x.person_id
       where x.case_id = c.id and x.role = 'author') as people,
      a.name as area, c.module_key, c.case_type,
      (select l.cnj from lawsuits.lawsuits l where l.case_id = c.id order by l.created_at limit 1) as lawsuit,
      c.stage, s.holder, s.why, s.step, s.step_since,
      coalesce(s.stagnant_after <= now(), false) as stagnant,
      r.display_name as responsible, c.opened_at, c.is_test
    from me
    join cases.cases c on c.org_id = me.org_id
    left join cases.case_state s on s.case_id = c.id
    left join core.firm_areas a on a.id = c.area_id
    left join core.profiles r on r.id = c.responsible_id
    cross join q
    cross join v
    where (p_area is null or c.area_id = p_area)
      and (nullif(p_type, '') is null or c.case_type = p_type)
      and private.case_view_ok(v.view, c.stage, c.origin, c.opened_at, c.stage_since, s.holder, s.stagnant_after,
            case when v.view = 'ajuizados_mes' then
              (select min(l.created_at) from lawsuits.lawsuits l where l.case_id = c.id and l.origin = 'filing') end)
      and (p_cut is null or private.gestao_case_cut_ok(p_cut, c.id, c.is_test, s.step, s.step_since, s.holder))
      and (q.text is null
           or c.number::text = q.digits
           or (char_length(q.digits) >= 9
               and exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id and l.cnj like '%' || q.digits || '%'))
           or exists (select 1 from cases.parties x join core.people p on p.id = x.person_id
                      where x.case_id = c.id
                        and ((q.words is not null
                              and not exists (select 1 from unnest(q.words) w
                                              where strpos(private.plain_words(p.full_name), w) = 0))
                             or (q.digits is not null and char_length(q.digits) >= 3
                                 and p.cpf like '%' || q.digits || '%'))))
  ),
  n as (select count(*) as total from rows),
  page as (
    select greatest(1, least(coalesce(p_size, 25), 100)) as size,
           greatest(coalesce(p_page, 1), 1) - 1 as asked
  )
  select r.*, n.total from rows r cross join n
  order by r.opened_at desc, r.number desc, r.id
  limit (select size from page)
  offset (select least(p.asked, greatest(((select total from n) - 1) / p.size, 0)) * p.size from page p)
$$;

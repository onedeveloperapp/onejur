-- The search at the top of the logged area (parity CA-097; docs/PLANO.md 4.3), for a person of the firm at aal2, in
-- one read: people first (by name, CPF or phone), then cases (by number, or by the name or CPF of who a case is for),
-- at most six of each. The conversations join with the attendance (F4). The words searched never travel in an address.
drop function if exists api.search_everything(text);
create or replace function api.search_everything(p_query text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with me as (
    select m.org_id from core.memberships m
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
  ),
  q as (
    select nullif(btrim(left(coalesce(p_query, ''), 80)), '') as text,
           nullif(regexp_replace(left(coalesce(p_query, ''), 80), '[^0-9]', '', 'g'), '') as digits
  )
  select jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name, 'cpf', x.cpf,
                                          'funnel_stage', x.funnel_stage) order by x.rank, x.full_name)
      from (
        select p.id, p.full_name, p.cpf, p.funnel_stage,
          case when p.full_name ilike q.text || '%' then 0 else 1 end as rank
        from me join core.people p on p.org_id = me.org_id
        where p.full_name ilike '%' || q.text || '%'
           or (q.digits is not null and char_length(q.digits) >= 3
               and (p.cpf like '%' || q.digits || '%' or p.phone like '%' || q.digits || '%'))
        order by rank, p.full_name
        limit 6) x), '[]'::jsonb),
    'cases', coalesce((
      select jsonb_agg(jsonb_build_object('id', y.id, 'number', y.number, 'people', y.people, 'area', y.area,
                                          'stage', y.stage, 'holder', y.holder) order by y.opened_at desc)
      from (
        select c.id, c.number, c.opened_at, c.stage, s.holder, a.name as area,
          (select string_agg(p.full_name, ', ' order by x.position, x.added_at)
           from cases.parties x join core.people p on p.id = x.person_id
           where x.case_id = c.id and x.role = 'author') as people
        from me join cases.cases c on c.org_id = me.org_id
        left join cases.case_state s on s.case_id = c.id
        left join core.firm_areas a on a.id = c.area_id
        where c.number::text = q.digits
           or exists (select 1 from cases.parties x join core.people p on p.id = x.person_id
                      where x.case_id = c.id
                        and (p.full_name ilike '%' || q.text || '%'
                             or (q.digits is not null and char_length(q.digits) >= 3
                                 and p.cpf like '%' || q.digits || '%')))
        order by c.opened_at desc
        limit 6) y), '[]'::jsonb))
  from q
  where q.text is not null and (char_length(q.text) >= 2 or q.digits is not null) and exists (select 1 from me)
$$;

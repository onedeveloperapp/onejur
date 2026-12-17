-- How many of the firm's cases each view of the list holds, by the same rule the list applies (parity CA-081, CA-082:
-- a count opens a list of the size it says), for a person of the firm at aal2; and the month's numbers against the same
-- days of the month before (in Brasília): the open ones then, the new ones, the filed ones and the ended ones. A cut of
-- the control (/controladoria, TR-054) narrows every count as it narrows the list (private.gestao_case_cut_ok), and so
-- does a cut of the marketing, which opens the view of every case (marketing-6).
drop function if exists api.cases_counts(uuid);
drop function if exists api.cases_counts(uuid, text);
-- The view of every case came in with its count: the row changed its shape.
drop function if exists api.cases_counts(uuid, text, jsonb);
create function api.cases_counts(p_area uuid, p_type text, p_cut jsonb default null)
returns table (
  abertos bigint, escritorio bigint, cliente bigint, tribunal bigint, parados bigint, encerrados bigint,
  novos_mes bigint, ajuizados_mes bigint, encerrados_mes bigint, todos bigint,
  abertos_antes bigint, novos_antes bigint, ajuizados_antes bigint, encerrados_antes bigint
)
language sql stable security definer set search_path = ''
as $$
  with b as (
    select private.month_start(-1) as prev_start, now() - interval '1 month' as prev_now
  ),
  c as (
    select c.id, c.stage, c.origin, c.opened_at, c.stage_since, s.holder, s.stagnant_after,
      (select min(l.created_at) from lawsuits.lawsuits l where l.case_id = c.id and l.origin = 'filing') as filed_at
    from core.memberships m
    join cases.cases c on c.org_id = m.org_id
    left join cases.case_state s on s.case_id = c.id
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
      and (p_area is null or c.area_id = p_area)
      and (nullif(p_type, '') is null or c.case_type = p_type)
      and (p_cut is null or private.gestao_case_cut_ok(p_cut, c.id, c.is_test, s.step, s.step_since, s.holder))
  )
  select
    count(*) filter (where private.case_view_ok('abertos', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('escritorio', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('cliente', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('tribunal', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('parados', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('encerrados', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('novos_mes', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('ajuizados_mes', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('encerrados_mes', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    count(*) filter (where private.case_view_ok('todos', c.stage, c.origin, c.opened_at, c.stage_since, c.holder, c.stagnant_after, c.filed_at)),
    -- The same days of the month before: open then (opened by then and not ended by then), and what came in them.
    count(*) filter (where c.opened_at <= b.prev_now
                       and not (c.stage in ('closed', 'refused') and c.stage_since <= b.prev_now)),
    count(*) filter (where c.origin <> 'import' and c.opened_at >= b.prev_start and c.opened_at < b.prev_now),
    count(*) filter (where c.filed_at >= b.prev_start and c.filed_at < b.prev_now),
    count(*) filter (where c.stage in ('closed', 'refused') and c.stage_since >= b.prev_start
                       and c.stage_since < b.prev_now
                       and (c.origin <> 'import' or c.stage_since > c.opened_at + interval '1 minute'))
  from c cross join b
$$;

-- Who reads the books takes the entries of a view as a file (FI-012): the whole view, with the same search, as Excel or
-- PDF, which the server writes from these rows. Within finance.exports_daily a day of Brasília per person (daily_limit,
-- with the limit) and finance_reports.export_rows rows a file (too_many, with how many); never in a support visit nor
-- without the second factor (the guard). On the record with the format and how many rows, never what was searched nor
-- the view. The views and the search are api.fin_entries': todos, receitas, despesas, cliente, separar, socios,
-- transferencias, automaticos, cancelados. Answers the rows, the newest day first.
drop function if exists api.fin_entries_export(text, text, text);
create or replace function api.fin_entries_export(p_view text, p_query text, p_format text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view');
  knobs jsonb := (select private.knobs());
  per_day int := greatest(coalesce((knobs -> 'finance' ->> 'exports_daily')::int, 20), 1);
  most int := least(greatest(coalesce((knobs -> 'finance_reports' ->> 'export_rows')::int, 20000), 100), 100000);
  taken int;
  answer jsonb;
  total int;
begin
  if p_format is null or p_format not in ('xlsx', 'pdf') then
    raise exception 'format' using errcode = '22023';
  end if;
  if coalesce(p_view, 'todos') not in ('todos', 'receitas', 'despesas', 'cliente', 'separar', 'socios',
                                       'transferencias', 'automaticos', 'cancelados') then
    raise exception 'view' using errcode = '22023';
  end if;
  select count(*)::int into taken from ops.audit_events a
  where a.org_id = firm and a.actor_id = auth.uid() and a.action = 'fin.entries_exported'
    and a.created_at >= private.brasilia_start(private.brasilia_today());
  if taken >= per_day then
    raise exception 'daily_limit' using errcode = '54000', detail = per_day::text;
  end if;
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select e.id, e.kind, e.cents, e.occurred_on, e.competence_on, a.name as account, c.name as category,
           x.name as center, e.counterparty, e.description, k.number as case_number, e.by_one,
           e.cancelled_reason, e.created_at
    from fin.entries e
    join fin.accounts a on a.id = e.account_id
    left join fin.categories c on c.id = e.category_id
    left join fin.cost_centers x on x.id = e.cost_center_id
    left join cases.cases k on k.id = e.case_id
    cross join q
    where e.org_id = firm
      and case coalesce(p_view, 'todos')
        when 'cancelados' then e.cancelled_at is not null
        when 'receitas' then e.cancelled_at is null and e.kind = 'income'
        when 'despesas' then e.cancelled_at is null and e.kind = 'expense'
        when 'cliente' then e.cancelled_at is null and e.kind = 'client_money'
        when 'separar' then e.cancelled_at is null and e.kind = 'client_money' and e.cents > 0
                            and e.apart_at is null and a.kind <> 'custody'
        when 'socios' then e.cancelled_at is null and e.kind = 'partner'
        when 'transferencias' then e.cancelled_at is null and e.kind = 'transfer'
        when 'automaticos' then e.cancelled_at is null and e.by_one
        else e.cancelled_at is null
      end
      and (q.text is null
           or e.counterparty ilike '%' || q.text || '%'
           or e.description ilike '%' || q.text || '%'
           or c.name ilike '%' || q.text || '%'
           or (q.digits is not null and k.number::text = q.digits))
  )
  select count(*)::int,
         coalesce(jsonb_agg(jsonb_build_object(
           'occurred_on', r.occurred_on, 'competence_on', r.competence_on, 'kind', r.kind, 'cents', r.cents,
           'account', r.account, 'category', r.category, 'center', r.center, 'counterparty', r.counterparty,
           'description', r.description, 'case_number', r.case_number, 'by_one', r.by_one,
           'cancelled_reason', r.cancelled_reason)
           order by r.occurred_on desc, r.created_at desc, r.id), '[]'::jsonb)
    into total, answer
  from rows r;
  if total > most then
    raise exception 'too_many' using errcode = '54000', detail = most::text;
  end if;
  perform private.record_audit('fin.entries_exported', firm, 'firm', firm::text,
    jsonb_build_object('format', p_format, 'rows', total));
  return jsonb_build_object('rows', answer, 'count', total, 'left', greatest(per_day - taken - 1, 0));
end
$$;

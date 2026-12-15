-- "Valores em atraso" on the Hoje (FI-079), to who reads the books: how many bills to receive are past their day of
-- Brasília unpaid, how much they still owe, the day the oldest fell due, and the two oldest with who owes, the case and
-- what is left of each. Read from the open bills, the lateness compared in the query. Null with the books closed or
-- below the level that reads them, so the card is not drawn.
drop function if exists api.fin_overdue();
create or replace function api.fin_overdue() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with late as (
    select b.id, b.counterparty, b.description, b.case_id, b.due_on, b.cents - b.paid_cents as owed, b.created_at
    from fin.bills b
    where b.org_id = private.firm() and b.direction = 'receive' and b.status = 'open' and b.paid_cents < b.cents
      and b.due_on < private.brasilia_today()
  )
  select case when private.firm() is null or not private.aal_ok() or not private.finance_reads()
               or private.finance_opened_on(private.firm()) is null then null
  else jsonb_build_object(
    'count', (select count(*)::int from late),
    'cents', (select coalesce(sum(l.owed), 0)::bigint from late l),
    'oldest', (select min(l.due_on) from late l),
    'first', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'counterparty', x.counterparty, 'description', x.description,
                                          'case_id', x.case_id, 'case_number', x.case_number, 'due_on', x.due_on,
                                          'cents', x.owed)
                       order by x.due_on, x.created_at, x.id)
      from (
        select l.*, k.number as case_number from late l left join cases.cases k on k.id = l.case_id
        order by l.due_on, l.created_at, l.id
        limit 2
      ) x), '[]'::jsonb)) end
$$;

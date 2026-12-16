-- One cost of marketing (parity MK-037), by its kind and id, while it is one: a bill to pay in the category Marketing
-- of the chart, not cancelled (a bill renegotiated counts only for what was paid of it before), or an entry of expense
-- in that category, not cancelled, that pays no bill (an entry that paid a bill takes the bill's channel). With who
-- charged, the description, the value, its day (a bill's due day, an entry's day) and where it stands.
create or replace function private.marketing_cost(p_kind text, p_id uuid)
returns table (org_id uuid, payee text, description text, cents bigint, day date, status text)
language sql stable security definer set search_path = ''
as $$
  select b.org_id, b.counterparty, b.description, b.cents, b.due_on, b.status
  from fin.bills b
  join fin.categories c on c.id = b.category_id and c.code = 'despesa.marketing'
  where p_kind = 'bill' and b.id = p_id and b.direction = 'pay' and b.status <> 'cancelled'
    and (b.status <> 'renegotiated' or b.paid_cents > 0)
  union all
  select e.org_id, e.counterparty, e.description, -e.cents, e.occurred_on, 'paid'
  from fin.entries e
  join fin.categories c on c.id = e.category_id and c.code = 'despesa.marketing'
  where p_kind = 'entry' and e.id = p_id and e.kind = 'expense' and e.cancelled_at is null
    and not exists (select 1 from fin.bill_payments p where p.entry_id = e.id and p.undone_at is null)
$$;

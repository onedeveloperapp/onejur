-- The costs of marketing of a firm (or of every firm, with none named) from a day on (parity MK-037), each with its row
-- of mkt.cost_channels when there is one: what private.marketing_cost says one cost is, for many at once. A bill's day
-- is its due day, an entry's the day it happened; paid_on is the day a bill was paid, when it was.
create or replace function private.marketing_costs(p_org uuid, p_from date)
returns table (org_id uuid, kind text, id uuid, payee text, description text, cents bigint, day date, paid_on date,
               status text, row_id uuid, proposed_channel text, proposed_by text, proposed_reason text,
               ai_failed boolean, channel text, confirmed_by uuid, confirmed_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select b.org_id, 'bill', b.id, b.counterparty, b.description, b.cents, b.due_on, b.paid_on, b.status,
         x.id, x.proposed_channel, x.proposed_by, x.proposed_reason, x.ai_failed_at is not null,
         x.channel, x.confirmed_by, x.confirmed_at
  from fin.bills b
  join fin.categories c on c.id = b.category_id and c.code = 'despesa.marketing'
  left join mkt.cost_channels x on x.bill_id = b.id
  where (p_org is null or b.org_id = p_org) and b.direction = 'pay' and b.status <> 'cancelled'
    and (b.status <> 'renegotiated' or b.paid_cents > 0) and b.due_on >= p_from
  union all
  select e.org_id, 'entry', e.id, e.counterparty, e.description, -e.cents, e.occurred_on, e.occurred_on, 'paid',
         x.id, x.proposed_channel, x.proposed_by, x.proposed_reason, x.ai_failed_at is not null,
         x.channel, x.confirmed_by, x.confirmed_at
  from fin.entries e
  join fin.categories c on c.id = e.category_id and c.code = 'despesa.marketing'
  left join mkt.cost_channels x on x.entry_id = e.id
  where (p_org is null or e.org_id = p_org) and e.kind = 'expense' and e.cancelled_at is null
    and e.occurred_on >= p_from
    and not exists (select 1 from fin.bill_payments p where p.entry_id = e.id and p.undone_at is null)
$$;

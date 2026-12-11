-- What a firm paid OneJur (parity OP-008), a part of the dossier of its own: what was received and what was given
-- back, in all, and its last twelve charges. A charge of the provider in memory (a rehearsal) is in no sum and says
-- so. Never the provider's ids nor the address of a bill.
create or replace function admin.firm_money(p_firm uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'received_cents', (
      select coalesce(sum(i.value_cents), 0)::bigint
      from billing.invoices i join billing.subscriptions s on s.id = i.subscription_id
      where i.org_id = p_firm and i.status = 'paid' and s.provider <> 'fake'),
    'returned_cents', (
      select coalesce(sum(i.value_cents), 0)::bigint
      from billing.invoices i join billing.subscriptions s on s.id = i.subscription_id
      where i.org_id = p_firm and i.status in ('refunded', 'chargeback') and s.provider <> 'fake'),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'value_cents', x.value_cents, 'due_date', x.due_date, 'status', x.status, 'method', x.method,
        'paid_on', x.paid_on, 'simulated', x.simulated) order by x.due_date desc, x.id)
      from (
        select i.id, i.value_cents, i.due_date, i.method, i.paid_on, s.provider = 'fake' as simulated,
               -- As the firm reads it: an unpaid charge of a subscription that ended was cancelled with it.
               case when i.status in ('pending', 'overdue') and s.status in ('abandoned', 'canceled')
                    then 'canceled' else i.status end as status
        from billing.invoices i join billing.subscriptions s on s.id = i.subscription_id
        where i.org_id = p_firm
        order by i.due_date desc, i.id
        limit 12
      ) x
    ), '[]'::jsonb));
end
$$;

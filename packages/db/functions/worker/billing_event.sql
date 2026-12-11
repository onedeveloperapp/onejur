-- One event of the provider, applied (parity ID-050): found by the provider's subscription id, the charge mirrored
-- in billing.invoices, the subscription moved, what it waited for opened or closed, the record written and what the
-- firm may settled again. Events come in any order and more than once: a charge never goes back from paid to failed,
-- nor from returned to paid. An event of a subscription OneJur has not recorded yet (its start's answer still on the
-- way) asks for another try (retry) for half an hour; after that it is kept as unknown and counted for the operator.
-- Returns the outcome, also kept on the inbox row.
create or replace function worker.billing_event(p_inbox bigint) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r billing.webhook_inbox;
  d jsonb;
  s billing.subscriptions;
  inv billing.invoices;
  v_outcome text;
  v_charge text;
  v_start date;
  v_through date;
  v_was text;
begin
  select * into r from billing.webhook_inbox x where x.id = p_inbox for update;
  if r.id is null or r.done_at is not null then
    return 'nothing';
  end if;
  d := r.data;
  select * into s from billing.subscriptions x
  where x.provider = r.provider and x.provider_subscription_id = d ->> 'subscriptionId'
  for update;
  if s.id is null then
    if r.received_at > now() - interval '30 minutes' then
      return 'retry';
    end if;
    update billing.webhook_inbox set done_at = now(), outcome = 'unknown_subscription' where id = r.id;
    perform private.alert_count('billing', 'unknown_subscription', r.kind);
    return 'unknown_subscription';
  end if;
  v_was := s.status;
  v_charge := left(d ->> 'chargeId', 100);

  if r.kind = 'paid' then
    v_start := coalesce((d ->> 'cycleStart')::date, (d ->> 'paidOn')::date);
    insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method,
                                  paid_on, invoice_url)
    values (s.org_id, s.id, v_charge, greatest(coalesce((d ->> 'valueCents')::int, 0), 0), v_start, 'paid', s.method,
            (d ->> 'paidOn')::date,
            case when (d ->> 'invoiceUrl') ~ '^https://' and char_length(d ->> 'invoiceUrl') <= 500 then d ->> 'invoiceUrl' end)
    on conflict (subscription_id, provider_charge_id) do update
    set status = 'paid', paid_on = excluded.paid_on, value_cents = excluded.value_cents,
        invoice_url = coalesce(excluded.invoice_url, billing.invoices.invoice_url), updated_at = now()
    where billing.invoices.status in ('pending', 'overdue');
    select * into inv from billing.invoices i where i.subscription_id = s.id and i.provider_charge_id = v_charge;
    if inv.status <> 'paid' then
      v_outcome := 'stale';
    elsif s.status = 'canceled' then
      -- Paid after the subscription ended: the money is the operator's to return in the provider's panel.
      perform private.alert_count('billing', 'paid_after_end', null);
      v_outcome := 'paid_after_end';
    elsif s.status = 'abandoned' and exists (
            select 1 from billing.subscriptions o
            where o.org_id = s.org_id and o.id <> s.id and o.status in ('checkout', 'active', 'past_due')) then
      perform private.alert_count('billing', 'paid_after_end', null);
      v_outcome := 'paid_after_end';
    else
      v_through := (inv.due_date + case s.cycle when 'yearly' then interval '1 year' else interval '1 month' end)::date;
      update billing.subscriptions x
      set status = 'active', paid_through = greatest(coalesce(x.paid_through, v_through), v_through),
          grace_until = null, checkout_expires_at = null, ended_at = null, updated_at = now()
      where x.id = s.id;
      perform private.attention_close('billing.payment_failed', s.org_id, 'subscription', s.id::text);
      perform private.attention_close('billing.checkout_pending', s.org_id, 'subscription', s.id::text);
      perform private.record_audit('billing.payment_received', s.org_id, 'invoice', inv.id::text,
        jsonb_build_object('value_cents', inv.value_cents, 'cycle_start', inv.due_date));
      if v_was in ('checkout', 'abandoned') then
        perform private.record_audit('billing.subscription_active', s.org_id, 'subscription', s.id::text,
          jsonb_build_object('plan', s.plan_key));
        perform private.usage_event('assinatura.ativa', s.org_id);
        -- Who manages the firm learns by e-mail: with Pix, nobody of the firm is on the page when it is paid.
        perform private.billing_mail('billing.subscription_active', s.id);
      end if;
      -- The coupon's last discounted charge is paid: the plan's price comes back at the provider, then here.
      if s.coupon_code is not null and s.coupon_ended_at is null and s.coupon_charges is not null
         and (select count(*) from billing.invoices i where i.subscription_id = s.id and i.status = 'paid')
             >= s.coupon_charges then
        perform private.enqueue('billing.coupon_end', s.id::text, s.org_id, '{}'::jsonb, now());
      end if;
      v_outcome := 'paid';
    end if;

  elsif r.kind = 'failed' then
    select * into inv from billing.invoices i where i.subscription_id = s.id and i.provider_charge_id = v_charge;
    if inv.id is null then
      insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method,
                                    invoice_url)
      values (s.org_id, s.id, v_charge, greatest(coalesce((d ->> 'valueCents')::int, 0), 0),
              coalesce(s.paid_through, s.first_due), 'overdue', s.method,
              case when (d ->> 'invoiceUrl') ~ '^https://' and char_length(d ->> 'invoiceUrl') <= 500 then d ->> 'invoiceUrl' end)
      returning * into inv;
    elsif inv.status = 'pending' then
      update billing.invoices i set status = 'overdue', updated_at = now() where i.id = inv.id;
    else
      update billing.webhook_inbox set done_at = now(), outcome = 'stale' where id = r.id;
      return 'stale';
    end if;
    if s.status = 'active' then
      update billing.subscriptions x set status = 'past_due', updated_at = now() where x.id = s.id;
    end if;
    perform private.record_audit('billing.payment_failed', s.org_id, 'invoice', inv.id::text,
      jsonb_build_object('value_cents', inv.value_cents, 'due_date', inv.due_date));
    v_outcome := 'failed';

  elsif r.kind = 'reverted' then
    select * into inv from billing.invoices i where i.subscription_id = s.id and i.provider_charge_id = v_charge
    for update;
    if inv.id is null or inv.status in ('refunded', 'chargeback') then
      update billing.webhook_inbox set done_at = now(), outcome = 'stale' where id = r.id;
      return 'stale';
    end if;
    update billing.invoices i
    set status = case d ->> 'how' when 'chargeback' then 'chargeback' else 'refunded' end, updated_at = now()
    where i.id = inv.id;
    if inv.status = 'paid' and s.paid_through is not null then
      -- The cycle that charge paid for is no longer paid: the paid time goes back to its start, with no grace.
      update billing.subscriptions x
      set paid_through = least(x.paid_through, inv.due_date),
          grace_until = case when x.status in ('active', 'past_due')
                              and private.brasilia_start(least(x.paid_through, inv.due_date)) <= now()
                             then now() else x.grace_until end,
          status = case when x.status = 'active' and private.brasilia_start(least(x.paid_through, inv.due_date)) <= now()
                        then 'past_due' else x.status end,
          cancel_at = case when x.cancel_at is not null then least(x.cancel_at, inv.due_date) end,
          updated_at = now()
      where x.id = s.id;
    end if;
    perform private.record_audit('billing.payment_reverted', s.org_id, 'invoice', inv.id::text,
      jsonb_build_object('how', d ->> 'how', 'value_cents', inv.value_cents));
    v_outcome := 'reverted';

  elsif r.kind = 'canceled' then
    if s.status in ('canceled', 'abandoned') then
      v_outcome := 'nothing';
    elsif s.status = 'checkout' then
      update billing.subscriptions x
      set status = 'abandoned', ended_at = now(), checkout_expires_at = null, updated_at = now()
      where x.id = s.id;
      perform private.attention_close('billing.checkout_pending', s.org_id, 'subscription', s.id::text);
      perform private.record_audit('billing.checkout_abandoned', s.org_id, 'subscription', s.id::text,
        jsonb_build_object('by', 'provider'));
      perform private.usage_event('checkout.abandonado', s.org_id);
      v_outcome := 'abandoned';
    else
      update billing.subscriptions x
      set status = 'canceled', ended_at = now(), grace_until = null, updated_at = now()
      where x.id = s.id;
      perform private.attention_close('billing.payment_failed', s.org_id, 'subscription', s.id::text);
      perform private.record_audit('billing.subscription_ended', s.org_id, 'subscription', s.id::text,
        jsonb_build_object('by', 'provider'));
      perform private.usage_event('assinatura.encerrada', s.org_id);
      perform private.billing_mail('billing.subscription_ended', s.id,
        jsonb_build_object('cause', case when s.status = 'past_due' then 'payment' else 'ended' end));
      v_outcome := 'canceled';
    end if;
  else
    v_outcome := 'ignored';
  end if;

  update billing.webhook_inbox set done_at = now(), outcome = v_outcome where id = r.id;
  perform private.billing_settle(s.org_id);
  return v_outcome;
end
$$;

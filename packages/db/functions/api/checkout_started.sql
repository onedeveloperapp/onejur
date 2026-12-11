-- The provider's answer to a checkout (parity ID-049), kept by who manages the firm: the provider's customer (on the
-- billing profile, for that provider), the subscription's id at the provider and its first charge, if it was read (an
-- event may have written it first). Once kept, the id never changes: another one is a conflict. Returns recorded.
create or replace function api.checkout_started(
  p_subscription uuid,
  p_customer text,
  p_provider_subscription text,
  p_charge jsonb default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  s billing.subscriptions;
  v_status text;
begin
  if coalesce(p_customer, '') = '' or char_length(p_customer) > 100 or coalesce(p_provider_subscription, '') = ''
     or char_length(p_provider_subscription) > 100 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into s from billing.subscriptions x where x.id = p_subscription and x.org_id = firm for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.provider_subscription_id is not null and s.provider_subscription_id <> p_provider_subscription then
    raise exception 'conflict' using errcode = '22023';
  end if;
  update billing.billing_profiles b
  set provider = s.provider, provider_customer_id = p_customer
  where b.org_id = firm and (b.provider, b.provider_customer_id) is distinct from (s.provider, p_customer);
  if s.provider_subscription_id is null then
    update billing.subscriptions x
    set provider_subscription_id = p_provider_subscription, updated_at = now()
    where x.id = s.id;
  end if;
  v_status := case p_charge ->> 'status' when 'overdue' then 'overdue' when 'pending' then 'pending' end;
  if p_charge is not null and v_status is not null and coalesce(p_charge ->> 'id', '') <> ''
     and (p_charge ->> 'dueDate') ~ '^\d{4}-\d{2}-\d{2}$' then
    insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method,
                                  invoice_url)
    values (firm, s.id, left(p_charge ->> 'id', 100), greatest(coalesce((p_charge ->> 'valueCents')::int, s.value_cents), 0),
            (p_charge ->> 'dueDate')::date, v_status,
            case when p_charge ->> 'method' in ('pix', 'credit_card') then p_charge ->> 'method' end,
            case when (p_charge ->> 'invoiceUrl') ~ '^https://' and char_length(p_charge ->> 'invoiceUrl') <= 500
                 then p_charge ->> 'invoiceUrl' end)
    on conflict (subscription_id, provider_charge_id) do nothing;
  end if;
  return 'recorded';
end
$$;

-- At an instant private.billing_settle enqueued (billing.settle): an end the firm scheduled that came is the end of the
-- subscription (the worker ended it at the provider first, worker.billing_settle_ends), and what the firm may is
-- settled again. Returns the source of what it may.
create or replace function worker.billing_settle(p_org uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s billing.subscriptions;
begin
  for s in
    select * from billing.subscriptions x
    where x.org_id = p_org and x.status = 'active' and x.cancel_at is not null
      and private.brasilia_start(x.cancel_at) <= now()
    for update
  loop
    update billing.subscriptions x
    set status = 'canceled', ended_at = private.brasilia_start(s.cancel_at), paid_through = least(x.paid_through, s.cancel_at),
        updated_at = now()
    where x.id = s.id;
    perform private.record_audit('billing.subscription_ended', p_org, 'subscription', s.id::text,
      jsonb_build_object('by', 'schedule', 'reason', s.cancel_reason));
    perform private.usage_event('assinatura.encerrada', p_org);
    perform private.billing_mail('billing.subscription_ended', s.id, '{"cause": "requested"}'::jsonb);
  end loop;
  return private.billing_settle(p_org);
end
$$;

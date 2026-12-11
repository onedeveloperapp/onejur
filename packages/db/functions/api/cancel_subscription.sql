-- Who manages the firm cancels the subscription, with the reason (parity ID-052), after the app told the provider: an
-- active one stops renewing and keeps its plan to the end of the paid time (cancel_at, undone while the period runs);
-- one past due, with no paid time to keep, ends now. Returns scheduled, ended or unchanged.
create or replace function api.cancel_subscription(p_reason text, p_note text default null) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), '');
  s billing.subscriptions;
begin
  if p_reason is null or p_reason not in ('price', 'not_using', 'missing_feature', 'switching', 'closing', 'other') then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if char_length(note) > 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into s from billing.subscriptions x
  where x.org_id = firm and x.status in ('active', 'past_due')
  for update;
  if s.id is null then
    raise exception 'no_subscription' using errcode = '22023';
  end if;
  if s.status = 'active' then
    if s.cancel_at is not null then
      return 'unchanged';
    end if;
    update billing.subscriptions x
    set cancel_at = s.paid_through, cancel_reason = p_reason, cancel_note = note, updated_at = now()
    where x.id = s.id;
    perform private.record_audit('billing.cancel_scheduled', firm, 'subscription', s.id::text,
      jsonb_build_object('reason', p_reason, 'ends_on', s.paid_through));
    perform private.usage_event('assinatura.cancelada', firm);
    perform private.billing_settle(firm);
    return 'scheduled';
  end if;
  update billing.subscriptions x
  set status = 'canceled', ended_at = now(), cancel_reason = p_reason, cancel_note = note, grace_until = null,
      updated_at = now()
  where x.id = s.id;
  perform private.attention_close('billing.payment_failed', firm, 'subscription', s.id::text);
  perform private.record_audit('billing.subscription_ended', firm, 'subscription', s.id::text,
    jsonb_build_object('by', 'firm', 'reason', p_reason));
  perform private.usage_event('assinatura.cancelada', firm);
  perform private.usage_event('assinatura.encerrada', firm);
  perform private.billing_mail('billing.subscription_ended', s.id, '{"cause": "requested"}'::jsonb);
  perform private.billing_settle(firm);
  return 'ended';
end
$$;

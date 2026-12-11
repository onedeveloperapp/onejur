-- Who manages the firm undoes the cancellation while the paid time runs (parity ID-052), after the app told the
-- provider: the subscription renews again. Returns undone or unchanged.
create or replace function api.undo_cancel() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  s billing.subscriptions;
begin
  select * into s from billing.subscriptions x
  where x.org_id = firm and x.status in ('active', 'past_due')
  for update;
  if s.id is null then
    raise exception 'no_subscription' using errcode = '22023';
  end if;
  if s.cancel_at is null then
    return 'unchanged';
  end if;
  if private.brasilia_start(s.cancel_at) <= now() then
    raise exception 'too_late' using errcode = '22023';
  end if;
  update billing.subscriptions x
  set cancel_at = null, cancel_reason = null, cancel_note = null, updated_at = now()
  where x.id = s.id;
  perform private.record_audit('billing.cancel_undone', firm, 'subscription', s.id::text, '{}'::jsonb);
  perform private.billing_settle(firm);
  return 'undone';
end
$$;

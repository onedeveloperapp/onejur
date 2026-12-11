-- The operator suspends a firm's paid subscription, or takes the suspension back (parity OP-032), with a note of 8 to
-- 500 characters: suspended, it holds no plan and the firm falls to a courtesy or to the floor at once; the provider
-- keeps charging, which only the firm or the provider ends. Who manages the firm is told on the bell. Returns
-- suspended, resumed or unchanged.
create or replace function admin.suspend_subscription(p_firm uuid, p_suspend boolean, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  sub billing.subscriptions;
  who uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_suspend is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  perform 1 from core.firm_entitlements e where e.org_id = p_firm for update;
  if not found then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  select * into sub from billing.subscriptions s
  where s.org_id = p_firm and s.status in ('active', 'past_due') for update;
  if sub.id is null then
    raise exception 'no_subscription' using errcode = '22023';
  end if;
  if (sub.suspended_at is not null) = p_suspend then
    return 'unchanged';
  end if;
  update billing.subscriptions s
  set suspended_at = case when p_suspend then now() end,
      suspended_by = case when p_suspend then auth.uid() end,
      suspended_note = case when p_suspend then note end,
      updated_at = now()
  where s.id = sub.id;
  perform private.billing_settle(p_firm);
  perform private.record_audit(
    case when p_suspend then 'admin.subscription_suspended' else 'admin.subscription_resumed' end,
    p_firm, 'subscription', sub.id::text, jsonb_build_object('plan', sub.plan_key, 'note', note));
  for who in select m.user_id from core.memberships m where m.org_id = p_firm and m.role in ('owner', 'admin') loop
    perform private.notify(who, p_firm, 'billing.suspension',
      case when p_suspend then 'escritorio.notice_suspended' else 'escritorio.notice_resumed' end,
      format('suspension:%s:%s:%s', sub.id, case when p_suspend then 'on' else 'off' end,
             extract(epoch from clock_timestamp())::bigint),
      '{}'::jsonb, '/settings/plano');
  end loop;
  return case when p_suspend then 'suspended' else 'resumed' end;
end
$$;

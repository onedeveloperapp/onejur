-- The e-mails of the firm's subscription (parity ID-050): reserved once per subscription, kind and person who manages
-- the firm account (the owner and the admins), then sent by the worker (ops.email_send), whose renderer reads the
-- subscription, the person and the plan the firm has after it again. The notice carries only why a subscription ended
-- (p_params: {"cause": "requested" | "payment" | "ended"}). Answers how many e-mails it reserved.
create or replace function private.billing_mail(p_kind text, p_subscription uuid, p_params jsonb default '{}'::jsonb)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s billing.subscriptions;
  who uuid;
  notice bigint;
  reserved int := 0;
begin
  if p_kind not in ('billing.subscription_active', 'billing.subscription_ended') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into s from billing.subscriptions x where x.id = p_subscription;
  if s.id is null then
    return 0;
  end if;
  for who in
    select m.user_id from core.memberships m
    where m.org_id = s.org_id and m.role in ('owner', 'admin')
    order by m.user_id
  loop
    notice := private.notice_reserve(p_kind, s.org_id, 'email', 'subscription', s.id::text, who::text, '',
      coalesce(p_params, '{}'::jsonb));
    if notice is not null then
      perform private.enqueue('ops.email_send', notice::text, s.org_id);
      reserved := reserved + 1;
    end if;
  end loop;
  return reserved;
end
$$;

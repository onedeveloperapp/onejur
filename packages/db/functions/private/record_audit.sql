-- The one way into the trail (docs/PLANO.md 4.2; rule 8; parity OP-020, OP-A15). A command calls it inside its own
-- transaction, so the act and its event commit together. The kind of actor is derived, never passed:
--   support  a transaction of a support visit (app.visit = on);
--   operator a signed-in operator acting through the role operator (app.operator = on, and private.operator_ok());
--   person   a signed-in person (auth.uid());
--   ai, client  what the worker or a link by token declared for the transaction (app.actor), only with no person;
--   system   anything else: the worker, a webhook, a migration.
-- It refuses an action that is not listed, an actor the action does not allow, and a person writing for a firm that
-- is not theirs. Returns the event's id.
create or replace function private.record_audit(
  p_action text,
  p_org uuid,
  p_entity_type text default null,
  p_entity_id text default null,
  p_metadata jsonb default '{}'::jsonb
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  kind text;
  allowed text[];
  event_id bigint;
begin
  kind := case
    when current_setting('app.visit', true) = 'on' then 'support'
    when uid is not null and current_setting('app.operator', true) = 'on' and private.operator_ok() then 'operator'
    when uid is not null then 'person'
    when current_setting('app.actor', true) in ('ai', 'client') then current_setting('app.actor', true)
    else 'system'
  end;
  select a.actor_types into allowed from ref.audit_actions a where a.action = p_action;
  if allowed is null then
    raise exception 'audit_action_unknown' using errcode = '22023', detail = p_action;
  end if;
  if not kind = any (allowed) then
    raise exception 'audit_actor_not_allowed' using errcode = '42501', detail = p_action || ' by ' || kind;
  end if;
  if kind in ('person', 'support') and p_org is not null and p_org is distinct from private.firm() then
    raise exception 'audit_other_firm' using errcode = '42501';
  end if;
  insert into ops.audit_events (org_id, actor_id, actor_type, action, entity_type, entity_id, metadata)
  values (p_org, uid, kind, p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb))
  returning id into event_id;
  return event_id;
end
$$;

-- A notice on a person's bell, idempotent by its source: the same source never rings twice. The words come from the
-- domain's catalog by message_key; params carry ids and numbers. Returns the id, or null when it already rang.
create or replace function private.notify(
  p_user uuid,
  p_org uuid,
  p_kind text,
  p_message_key text,
  p_source_key text,
  p_params jsonb default '{}'::jsonb,
  p_link text default null
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  -- A person rings only their own firm's bells; the operator, acting as the operator, rings the person a visit is for.
  if auth.uid() is not null and p_org is distinct from private.firm()
     and not (current_setting('app.operator', true) = 'on' and private.operator_ok()) then
    raise exception 'notify_other_firm' using errcode = '42501';
  end if;
  insert into msg.notifications (org_id, user_id, kind, message_key, params, link, source_key)
  values (p_org, p_user, p_kind, p_message_key, coalesce(p_params, '{}'::jsonb), p_link, p_source_key)
  on conflict (user_id, source_key) do nothing
  returning id into v_id;
  -- The browser's notice of the line, on the devices where the person allowed it (parity AT-054).
  if v_id is not null then
    perform private.push_due(p_user, p_org, 'n:' || v_id);
    -- And on the person's own WhatsApp, from OneJur's number, when the line cannot wait (the user, 2026-12-15).
    perform private.team_whatsapp_due(v_id);
  end if;
  return v_id;
end
$$;

-- One line of a timeline (of a case, a task, a conversation), with the kind of actor derived as the trail derives it.
create or replace function private.record_event(
  p_entity_type text,
  p_entity_id text,
  p_org uuid,
  p_kind text,
  p_detail jsonb default '{}'::jsonb
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_id bigint;
begin
  if uid is not null and p_org is distinct from private.firm() then
    raise exception 'event_other_firm' using errcode = '42501';
  end if;
  insert into ops.entity_events (org_id, entity_type, entity_id, kind, actor_type, actor_id, detail)
  values (
    p_org, p_entity_type, p_entity_id, p_kind,
    case
      when current_setting('app.visit', true) = 'on' then 'support'
      when uid is not null then 'person'
      when current_setting('app.actor', true) in ('ai', 'client') then current_setting('app.actor', true)
      else 'system'
    end,
    uid, coalesce(p_detail, '{}'::jsonb)
  )
  returning id into v_id;
  return v_id;
end
$$;

-- A person's process notices stopped or taken back (parity AT-058; the owner, 2026-11-03): by the client on their link,
-- or by a person of the firm the client asked; on the person's WhatsApp, for the whole firm, as SAIR does. Taking it back
-- clears every stop of that WhatsApp, the client's own word on it included, and wakes the case. Returns whether the
-- notices are stopped now.
create or replace function private.notices_stop(p_org uuid, p_case uuid, p_person uuid, p_stop boolean, p_source text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_wa text;
begin
  select private.wa_of(p.phone) into v_wa from core.people p where p.id = p_person and p.org_id = p_org;
  if v_wa is null then
    raise exception 'no_phone' using errcode = '22023';
  end if;
  if coalesce(p_stop, false) then
    insert into msg.stops (org_id, wa_id, source, recorded_by)
    values (p_org, v_wa, p_source, case when p_source = 'firm' then auth.uid() end)
    on conflict (org_id, wa_id) do nothing;
    if found then
      perform private.record_audit('msg.notices_stopped', p_org, 'case', p_case::text, jsonb_build_object('by', p_source));
    end if;
    return true;
  end if;
  delete from msg.stops t where t.org_id = p_org and t.wa_id = v_wa;
  if found then
    perform private.record_audit('msg.notices_resumed', p_org, 'case', p_case::text, jsonb_build_object('by', p_source));
    perform private.enqueue('msg.client_notice', p_case::text, p_org, '{}'::jsonb, now());
  end if;
  return false;
end
$$;

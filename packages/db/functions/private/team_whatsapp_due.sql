-- A line of a person's bell that cannot wait goes to their own WhatsApp too, from OneJur's number (the user,
-- 2026-12-15: OneJur's notices are only for the firms' teams, never a client): only the lines the setting
-- team_whatsapp_keys names, only while OneJur's number is in use, only to a person who gave their WhatsApp and did not
-- turn this off. Reserved once per line (ops.outbound_notices, msg.team_whatsapp) and sent by the worker.
create or replace function private.team_whatsapp_due(p_notification bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  nt msg.notifications;
  v_notice bigint;
begin
  select * into nt from msg.notifications x where x.id = p_notification;
  if nt.id is null
     or not (coalesce((select private.knobs()) -> 'team_whatsapp_keys', '[]'::jsonb) ? nt.message_key)
     or not exists (select 1 from msg.platform_numbers p where p.state = 'active')
     or not exists (select 1 from core.person_settings s where s.user_id = nt.user_id and s.whatsapp is not null
                    and s.team_whatsapp) then
    return;
  end if;
  -- Reserved here, not through private.notice_reserve: the operator rings a person of a visit's firm, which is not theirs.
  insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, params)
  values (nt.org_id, 'msg.team_whatsapp', 'whatsapp', 'notification', nt.id::text, nt.user_id::text, '',
          jsonb_build_object('notification', nt.id))
  on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
  returning id into v_notice;
  if v_notice is not null then
    perform private.enqueue('msg.team_whatsapp', v_notice::text, nt.org_id, '{}'::jsonb, now());
  end if;
end
$$;

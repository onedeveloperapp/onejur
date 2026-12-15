-- A line of the bell owed to a person's WhatsApp, claimed once before it is sent (msg.team_whatsapp; the user,
-- 2026-12-15): the person's WhatsApp, OneJur's number by its session, and the line's words by its catalog key, read at
-- the send. Skipped, with why, when the person already read the line on the bell, left the firm, took their WhatsApp
-- out or turned this off, when OneJur has no number in use, or past the setting team_whatsapp_per_hour (6) lines sent
-- to the person in the last hour. Null when there is nothing to send.
create or replace function worker.team_whatsapp_claim(p_notice bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  o ops.outbound_notices;
  nt msg.notifications;
  v_to text;
  v_session text;
  v_most int := coalesce(((select private.knobs()) ->> 'team_whatsapp_per_hour')::int, 6);
  v_skip text;
begin
  select * into o from ops.outbound_notices x where x.id = p_notice and x.kind = 'msg.team_whatsapp' for update;
  if o.id is null or o.state <> 'reserved' then
    return null;
  end if;
  select * into nt from msg.notifications x where x.id = o.subject_id::bigint;
  select s.whatsapp into v_to from core.person_settings s where s.user_id = nt.user_id and s.team_whatsapp;
  select p.session_id into v_session from msg.platform_numbers p where p.state = 'active';
  v_skip := case
    when nt.id is null then 'gone'
    when nt.read_at is not null then 'read'
    when nt.org_id is not null and not exists (select 1 from core.memberships m where m.org_id = nt.org_id
                                               and m.user_id = nt.user_id) then 'left'
    when v_to is null then 'no_whatsapp'
    when v_session is null then 'no_number'
    when (select count(*) from ops.outbound_notices x
          where x.kind = 'msg.team_whatsapp' and x.recipient = o.recipient and x.state in ('sending', 'sent', 'unconfirmed')
            and x.reserved_at > now() - interval '1 hour') >= v_most then 'too_many'
  end;
  if v_skip is not null then
    update ops.outbound_notices set state = 'skipped', reason = v_skip where id = o.id;
    return null;
  end if;
  update ops.outbound_notices set state = 'sending', sending_at = now() where id = o.id;
  return jsonb_build_object('to', v_to, 'session_id', v_session, 'message_key', nt.message_key, 'params', nt.params,
                            'link', nt.link);
end
$$;

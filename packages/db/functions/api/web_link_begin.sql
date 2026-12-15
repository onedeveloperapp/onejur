-- Who manages the firm account links the firm's WhatsApp by WhatsApp Web (the user, 2026-12-15, for the pilot; the
-- decision of 2026-11-11 and D55), at aal2, after reading the risk and accepting it (p_accept, the version of the words
-- the screen shows, 2026-12-15): WhatsApp may ban the number, and the phone must stay with WhatsApp working. The worker
-- makes the session at the platform's OpenWA and writes its QR on the linking (msg.web_link). A firm whose number of
-- WhatsApp Web is in use reads the QR again for the same session, so its conversations stay with the number; a number
-- of another way is refused. An open linking is the same one; one forgotten past ten minutes ends first. On the record.
create or replace function api.web_link_begin(p_accept boolean) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  n msg.numbers;
  l msg.web_links;
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_accept is not true then
    raise exception 'risk_not_accepted' using errcode = '22023';
  end if;
  select * into n from msg.numbers x where x.org_id = firm and x.state = 'active' for update;
  if n.id is not null and n.provider <> 'openwa' then
    raise exception 'number_in_use' using errcode = '23505';
  end if;
  select * into l from msg.web_links x where x.org_id = firm and x.ended_at is null for update;
  if l.id is not null then
    if l.created_at > now() - interval '10 minutes' then
      return l.id;
    end if;
    update msg.web_links set state = 'expired', qr = null, failure = 'forgotten', ended_at = now(), updated_at = now()
    where id = l.id;
  end if;
  insert into msg.web_links (org_id, asked_by, risk_version, number_id, session_id)
  values (firm, auth.uid(), '2026-12-15', n.id, case when n.id is not null then n.phone_number_id end)
  returning id into v_id;
  perform private.enqueue('msg.web_link', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('msg.web_link_asked', firm, 'whatsapp_link', v_id::text,
    jsonb_build_object('again', n.id is not null, 'risk_version', '2026-12-15'));
  return v_id;
end
$$;

-- An operator links OneJur's own WhatsApp by WhatsApp Web (the user, 2026-12-15): the worker makes the session at the
-- platform's OpenWA and writes its QR, read with the phone of OneJur's number. With a number in use, the QR is read
-- again for the same session. An open linking is the same one; one forgotten past ten minutes ends first.
create or replace function admin.platform_link_begin() returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p msg.platform_numbers;
  l msg.web_links;
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into p from msg.platform_numbers x where x.state = 'active' for update;
  select * into l from msg.web_links x where x.org_id is null and x.ended_at is null for update;
  if l.id is not null then
    if l.created_at > now() - interval '10 minutes' then
      return l.id;
    end if;
    update msg.web_links set state = 'expired', qr = null, failure = 'forgotten', ended_at = now(), updated_at = now()
    where id = l.id;
  end if;
  insert into msg.web_links (org_id, asked_by, number_id, session_id)
  values (null, auth.uid(), p.id, p.session_id)
  returning id into v_id;
  perform private.enqueue('msg.web_link', v_id::text, null, '{}'::jsonb, now());
  perform private.record_audit('msg.platform_link_asked', null, 'whatsapp_link', v_id::text,
    jsonb_build_object('again', p.id is not null));
  return v_id;
end
$$;

-- The phone read the QR, and the session answers as ready with its number (the user, 2026-12-15): the number is
-- recorded, and the linking ends. Of a firm: the number read again for the same session must be the same phone; a new
-- one comes back as the firm's earlier number of WhatsApp Web when it is the same phone (its conversations stay with it),
-- or is a new number, one in use per firm. Of OneJur (org_id null): OneJur's own number, which replaces the one before.
-- A phone that is another firm's number, or OneJur's, is never linked a second time. Returns linked, or why not
-- (other_phone, phone_elsewhere, number_in_use, number_gone, ended); the worker then unlinks the phone from the session.
create or replace function worker.web_link_linked(p_link uuid, p_phone text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l msg.web_links;
  n msg.numbers;
  p msg.platform_numbers;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_number uuid;
  v_refused text;
begin
  select * into l from msg.web_links x where x.id = p_link for update;
  if l.id is null or l.ended_at is not null then
    return 'ended';
  end if;
  if v_phone !~ '^[0-9]{8,15}$' or l.session_id is null then
    raise exception 'link_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from msg.numbers x where x.state = 'active' and x.display_phone = v_phone
             and x.org_id is distinct from l.org_id)
     or (l.org_id is not null and exists (select 1 from msg.platform_numbers x
                                          where x.state = 'active' and x.display_phone = v_phone)) then
    v_refused := 'phone_elsewhere';
  elsif l.org_id is null then
    select * into p from msg.platform_numbers x where x.state = 'active' for update;
    if p.id is not null and p.session_id = l.session_id and p.display_phone <> v_phone then
      v_refused := 'other_phone';
    else
      update msg.platform_numbers
      set state = 'disconnected', disconnected_at = now(), disconnect_reason = 'replaced'
      where state = 'active' and session_id <> l.session_id;
      insert into msg.platform_numbers (session_id, display_phone, connected_by, web_checked_at)
      values (l.session_id, v_phone, l.asked_by, now())
      on conflict (session_id) do update
      set state = 'active', display_phone = excluded.display_phone, web_state = 'ready', web_offline_since = null,
          web_told_at = null, web_checked_at = now(), disconnected_at = null, disconnect_reason = null,
          session_ended_at = null,
          connected_by = case when msg.platform_numbers.state = 'active' then msg.platform_numbers.connected_by
                              else excluded.connected_by end,
          connected_at = case when msg.platform_numbers.state = 'active' then msg.platform_numbers.connected_at
                              else now() end
      returning id into v_number;
      perform private.record_audit('msg.platform_number_connected', null, 'platform_number', v_number::text,
        jsonb_build_object('again', p.id is not null and p.session_id = l.session_id));
    end if;
  elsif l.number_id is not null then
    select * into n from msg.numbers x where x.id = l.number_id for update;
    if n.id is null or n.state <> 'active' or n.phone_number_id <> l.session_id then
      v_refused := 'number_gone';
    elsif n.display_phone <> v_phone then
      v_refused := 'other_phone';
    else
      update msg.numbers
      set web_state = 'ready', web_offline_since = null, web_told_at = null, web_checked_at = now(), updated_at = now()
      where id = n.id;
      v_number := n.id;
    end if;
  elsif exists (select 1 from msg.numbers x where x.org_id = l.org_id and x.state = 'active') then
    v_refused := 'number_in_use';
  else
    select * into n from msg.numbers x
    where x.org_id = l.org_id and x.provider = 'openwa' and x.display_phone = v_phone
    order by x.connected_at desc limit 1
    for update;
    if n.id is not null then
      -- The earlier session of this number, if it was never ended at OpenWA, is ended now.
      if n.session_ended_at is null and n.phone_number_id <> l.session_id then
        perform private.enqueue('msg.web_unlink', n.phone_number_id, l.org_id, '{}'::jsonb, now());
      end if;
      update msg.numbers
      set phone_number_id = l.session_id, state = 'active', disconnected_at = null, disconnect_reason = null,
          web_state = 'ready', web_offline_since = null, web_told_at = null, web_checked_at = now(),
          session_ended_at = null, connected_by = l.asked_by, connected_at = now(), updated_at = now()
      where id = n.id;
      v_number := n.id;
    else
      insert into msg.numbers (org_id, provider, phone_number_id, display_phone, mode, connected_by, web_state,
                               web_checked_at)
      values (l.org_id, 'openwa', l.session_id, v_phone, 'coexistence', l.asked_by, 'ready', now())
      returning id into v_number;
    end if;
    perform private.record_audit('msg.number_connected', l.org_id, 'whatsapp_number', v_number::text,
      jsonb_build_object('provider', 'openwa'));
  end if;
  if v_refused is not null then
    update msg.web_links set state = 'failed', qr = null, phone = v_phone, failure = v_refused, ended_at = now(),
                             updated_at = now()
    where id = l.id;
    return v_refused;
  end if;
  update msg.web_links
  set state = 'linked', qr = null, phone = v_phone, number_id = coalesce(number_id, v_number), ended_at = now(),
      updated_at = now()
  where id = l.id;
  return 'linked';
end
$$;

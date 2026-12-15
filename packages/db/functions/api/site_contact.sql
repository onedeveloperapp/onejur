-- A visitor writes to OneJur's team by the site's contact (parity SP-002; D5: "Falar com a equipe"): kept, and told to
-- the operators by e-mail through the queue (reserved before it is sent, so nothing is lost when the e-mail cannot go
-- yet). The network is kept only as an HMAC, never the IP; at most five from one network an hour. Returns sent or
-- too_many. For the server, which checks the form's honeypot before calling.
create or replace function api.site_contact(p_name text, p_email text, p_message text, p_network text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_message text := btrim(coalesce(p_message, ''));
  v_network text := case when p_network ~ '^[0-9a-f]{64}$' then p_network end;
  v_id uuid;
  v_notice bigint;
begin
  if char_length(v_name) not between 2 and 200 or char_length(v_email) > 200
     or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(v_message) not between 2 and 5000 then
    raise exception 'contact_invalid' using errcode = '22023';
  end if;
  if v_network is not null and (select count(*) from pub.leads l where l.network = v_network
                                and l.created_at > now() - interval '1 hour') >= 5 then
    return 'too_many';
  end if;
  insert into pub.leads (name, email, message, network) values (v_name, v_email, v_message, v_network)
  returning id into v_id;
  perform private.record_audit('pub.contact_received', null, 'lead', v_id::text, '{}'::jsonb);
  v_notice := private.notice_reserve('pub.contact', null, 'email', 'lead', v_id::text, 'operators');
  if v_notice is not null then
    perform private.enqueue('ops.email_send', v_notice::text, null);
  end if;
  return 'sent';
end
$$;

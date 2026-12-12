-- A device where the person allows the browser's notices (parity AT-054): its subscription kept as theirs (a browser
-- another person used before passes to whoever subscribes it now). Returns how many devices the person has.
create or replace function api.push_device_save(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if coalesce(p_endpoint, '') !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,32}$' then
    raise exception 'device_invalid' using errcode = '22023';
  end if;
  insert into core.push_devices (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, nullif(left(btrim(coalesce(p_label, '')), 80), ''))
  on conflict (endpoint) do update
  set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label, failures = 0;
  return (select count(*)::int from core.push_devices d where d.user_id = auth.uid());
end
$$;

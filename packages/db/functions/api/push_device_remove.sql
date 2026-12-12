-- The person turns the browser's notices off on a device (parity AT-054). Returns how many devices are left.
create or replace function api.push_device_remove(p_endpoint text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  delete from core.push_devices d where d.user_id = auth.uid() and d.endpoint = p_endpoint;
  return (select count(*)::int from core.push_devices d where d.user_id = auth.uid());
end
$$;

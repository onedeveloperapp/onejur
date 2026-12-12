-- What a push service answered for a device (parity AT-054): kept, gone for good (the browser dropped it), or a
-- failure, the device dropped after ten in a row.
create or replace function worker.push_settled(p_device uuid, p_outcome text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_outcome = 'ok' then
    update core.push_devices set failures = 0, last_ok_at = now() where id = p_device;
  elsif p_outcome = 'gone' then
    delete from core.push_devices where id = p_device;
  else
    update core.push_devices set failures = failures + 1 where id = p_device;
    delete from core.push_devices where id = p_device and failures >= 10;
  end if;
end
$$;

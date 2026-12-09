-- The send begins: marked before the vendor is called, so a crash in between leaves 'sending', never a second send.
create or replace function worker.notice_sending(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ops.outbound_notices set state = 'sending', sending_at = now() where id = p_id and state = 'reserved';
  return found;
end
$$;

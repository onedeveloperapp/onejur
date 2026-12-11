-- The signature platform's stand-in (SIGNATURES_SIMULATOR): see worker.simulator_create.
create or replace function worker.simulator_cancel(p_id text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_status text;
begin
  select s.status into v_status from docs.simulated_envelopes s where s.id = p_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_status = 'signed' then
    return 'already_signed';
  end if;
  if v_status <> 'pending' then
    return 'already_ended';
  end if;
  update docs.simulated_envelopes set status = 'cancelled' where id = p_id;
  return 'cancelled';
end
$$;

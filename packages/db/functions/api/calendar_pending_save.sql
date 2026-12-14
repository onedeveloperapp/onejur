-- A connection of the firm's Google calendar in course (parity TB-055): the state's hash, kept ten minutes for who
-- started it; an older one of the same person goes.
create or replace function api.calendar_pending_save(p_state text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.calendar_manager();
begin
  delete from core.calendar_pending where user_id = auth.uid() or expires_at < now();
  insert into core.calendar_pending (state_hash, org_id, user_id) values (sha256(convert_to(p_state, 'UTF8')), firm, auth.uid());
end
$$;

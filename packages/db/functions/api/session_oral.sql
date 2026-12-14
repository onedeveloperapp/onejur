-- The lawyer says the registration for oral argument was made, or that there is none in this session, or withdraws a
-- session that will not be (parity TB-057). The line of the limit closes.
create or replace function api.session_oral(p_session uuid, p_oral text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  s lawsuits.judgment_sessions;
begin
  select * into s from lawsuits.judgment_sessions x where x.id = p_session and x.org_id = firm for update;
  if not found then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;
  if p_oral = 'withdrawn' then
    update lawsuits.judgment_sessions set status = 'withdrawn', updated_at = now() where id = s.id;
  elsif p_oral in ('registered', 'declined', 'pending') then
    update lawsuits.judgment_sessions set oral = p_oral, oral_by = auth.uid(), oral_at = now(), updated_at = now()
    where id = s.id;
  else
    raise exception 'session_oral' using errcode = '22023';
  end if;
  perform private.session_lines(s.id);
  perform private.record_audit('lawsuits.session_oral', firm, 'session', s.id::text, jsonb_build_object('oral', p_oral));
end
$$;

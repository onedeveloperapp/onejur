-- A person of the firm ends the client's link of a case at once (parity CA-063): its token stops opening, and the case
-- waits for a new one. Never in a support visit.
drop function if exists api.client_link_end_now(uuid);
create or replace function api.client_link_end_now(p_case uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v int;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  perform 1 from cases.cases c where c.id = p_case and c.org_id = v_firm for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  v := private.client_link_end(p_case, null, 'by_firm', auth.uid());
  if v > 0 then
    perform private.record_event('case', p_case::text, v_firm, 'case.link_ended', jsonb_build_object('reason', 'by_firm'));
    perform private.record_audit('cases.client_link_ended', v_firm, 'case', p_case::text,
      jsonb_build_object('reason', 'by_firm'));
    perform private.enqueue('cases.state', p_case::text, v_firm);
  end if;
  return v;
end
$$;

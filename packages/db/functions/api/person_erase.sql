-- A person's data erased at their request (parity CA-098; D10): who decides for the firm does it, never while a case of
-- the person is open. What goes and what stays is private.person_forget's, which a restored copy runs again. Recorded
-- with counts only (ops.erasures and the audit), and one line of ids and instant for the copy outside the vendor
-- (private.erasure_line, docs/PLANO.md 4.8), appended there by the queue, never waited for here. Returns the counts.
create or replace function api.person_erase(p_person uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  p core.people;
  v_counts jsonb;
begin
  if not private.firm_decider() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into p from core.people x where x.id = p_person and x.org_id = firm for update;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if p.erased_at is not null then
    raise exception 'person_erased' using errcode = '22023';
  end if;
  if exists (select 1 from cases.parties x join cases.cases c on c.id = x.case_id
             where x.person_id = p.id and c.stage not in ('closed', 'refused')) then
    raise exception 'person_has_open_case' using errcode = '22023';
  end if;
  -- A part of the person's money still owed, held or waiting for the judge keeps their data (FI-066).
  if private.finance_person_money_waits(p.id) then
    raise exception 'person_money_waits' using errcode = '22023';
  end if;

  v_counts := private.person_forget(firm, p.id, auth.uid());

  insert into ops.erasures (org_id, subject_type, subject_id, done_by, counts)
  values (firm, 'person', p.id::text, auth.uid(), v_counts);
  perform private.erasure_line('person', firm, p.id);
  perform private.record_audit('cases.person_erased', firm, 'person', p.id::text, v_counts);
  return v_counts;
end
$$;

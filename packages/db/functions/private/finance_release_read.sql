-- A credit of the statement the conciliation read as the money of an expected alvará (FI-060, step 2 of
-- conciliacao-v1), its entry already written by the conciliation as a client's money (p_entry, in the line's account).
-- What it does, in the conciliation's transaction:
--   an alvará nothing was received of: the court's fact is recorded as received on the line's day and for the line's
--     value, and its release is made at once, received by OneJur with that entry, on the path the case or the firm
--     chose (private.finance_money_path); its split (fin.split_release) and its success fee (fin.success_fee) are
--     enqueued; on the ledger (fin.release_read) and the case's timeline;
--   an alvará a person registered as received whose release has no credit yet: the entry becomes its credit, and a
--     release already split keeps the firm's part as revenue now (private.finance_release_keep).
-- Anything else (a fact that is no alvará of the firm, a release whose credit was read already, an entry that is not a
-- client's money coming in) raises not_expected, and the conciliation leaves the line to a person. Answers the
-- release.
create or replace function private.finance_release_read(p_fact uuid, p_line uuid, p_entry uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e fin.entries;
  l fin.statement_lines;
  f lawsuits.facts;
  r fin.releases;
  v_path text;
  v_by_one boolean;
begin
  select * into e from fin.entries where id = p_entry and cancelled_at is null;
  select * into l from fin.statement_lines where id = p_line;
  select * into f from lawsuits.facts where id = p_fact for update;
  if e.id is null or l.id is null or f.id is null or f.org_id <> e.org_id or l.org_id <> e.org_id
     or f.kind <> 'alvara' or f.status = 'corrected' or e.kind <> 'client_money' or e.cents <= 0 then
    raise exception 'not_expected' using errcode = '22023';
  end if;
  select * into r from fin.releases where fact_id = f.id for update;
  if r.id is not null then
    if r.received_entry_id is not null then
      raise exception 'not_expected' using errcode = '22023';
    end if;
    update fin.releases set received_entry_id = e.id where id = r.id;
    perform private.finance_release_keep(r.id);
    return r.id;
  end if;
  v_by_one := f.received_on is null;
  if v_by_one then
    update lawsuits.facts set received_on = l.posted_on, received_cents = abs(l.cents), received_at = now(),
      received_by = null
    where id = f.id
    returning * into f;
  end if;
  v_path := (private.finance_money_path(f.case_id, f.lawsuit_id)).path;
  insert into fin.releases (org_id, case_id, lawsuit_id, fact_id, path, received_cents, received_on, received_by_one,
                            received_entry_id)
  values (f.org_id, f.case_id, f.lawsuit_id, f.id, v_path, f.received_cents, f.received_on, v_by_one, e.id)
  returning * into r;
  perform private.enqueue('fin.split_release', r.id::text, r.org_id);
  perform private.enqueue('fin.success_fee', f.id::text, f.org_id);
  perform private.record_work('fin.release_read', r.org_id, r.case_id, 'fact', f.id::text);
  perform private.record_audit('fin.release_read', r.org_id, 'fact', f.id::text,
    jsonb_build_object('release', r.id, 'line', l.id, 'cents', r.received_cents));
  perform private.record_event('case', r.case_id::text, r.org_id, 'case.money_received',
    jsonb_build_object('fact', f.id, 'release', r.id, 'by_one', true));
  return r.id;
end
$$;

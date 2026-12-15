-- An alvará registered as received makes its release (FI-055, FI-090), by the work fin.release_received the lawsuits'
-- command enqueued: once per court's fact, on the path the case or the firm chose where the court accepts it
-- (private.finance_money_path), the value and the day received; its split is due (fin.split_release). On the case's
-- timeline. Answers the release, or null for a fact that is gone, no alvará, corrected or not received.
create or replace function worker.fin_release_received(p_fact uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f lawsuits.facts;
  v_id uuid;
begin
  select * into f from lawsuits.facts
  where id = p_fact and kind = 'alvara' and status <> 'corrected' and received_on is not null
  for update;
  if not found then
    return null;
  end if;
  select r.id into v_id from fin.releases r where r.fact_id = f.id;
  if v_id is not null then
    return v_id;
  end if;
  insert into fin.releases (org_id, case_id, lawsuit_id, fact_id, path, received_cents, received_on)
  values (f.org_id, f.case_id, f.lawsuit_id, f.id, (private.finance_money_path(f.case_id, f.lawsuit_id)).path,
          f.received_cents, f.received_on)
  returning id into v_id;
  perform private.enqueue('fin.split_release', v_id::text, f.org_id);
  perform private.record_event('case', f.case_id::text, f.org_id, 'case.money_received',
    jsonb_build_object('fact', f.id, 'release', v_id, 'by_one', false));
  return v_id;
end
$$;

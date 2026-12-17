-- fin.fee_terms_read is due (E: the hourly net, parity FI-042) for every reading that waits with no job; one asked more
-- than an hour ago with no job is failed as lost instead, and the books offer to read again. A firm that keeps its
-- books in OneJur whose default contract OneJur never read as it is now (a model written before the reading existed,
-- a reading the day's limit left out) is read too.
create or replace function worker.reconcile_fee_terms_reading() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
  v_more int;
begin
  update fin.fee_terms_readings r set status = 'failed', code = 'lost', finished_at = now()
  where r.status = 'waiting' and r.asked_at < now() - interval '1 hour'
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.fee_terms_read' and j.key = r.org_id::text);
  select count(private.enqueue('fin.fee_terms_read', r.org_id::text, r.org_id))::int into v
  from fin.fee_terms_readings r
  where r.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.fee_terms_read' and j.key = r.org_id::text);
  select count(*) filter (where private.fee_terms_read_due(o.org_id, null))::int into v_more
  from core.firm_operation o
  where o.keeps_finance
    and exists (select 1 from docs.models m where m.org_id = o.org_id and m.document = 'contrato' and m.is_default);
  return v + v_more;
end
$$;

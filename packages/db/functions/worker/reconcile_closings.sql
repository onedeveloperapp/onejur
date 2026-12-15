-- work.closing is due for every case not refused that has a paper signed (without one nothing closes) and no closing
-- kept, whose closing was never computed or was computed before its facts last moved (its revision behind the case's),
-- each with no job waiting (E: the hourly net; docs/PLANO.md 4.5). Answers how many it enqueued.
create or replace function worker.reconcile_closings() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  select count(private.enqueue('work.closing', c.id::text, c.org_id))::int into v
  from cases.cases c
  left join cases.closings k on k.case_id = c.id
  where c.stage <> 'refused'
    and exists (select 1 from docs.signature_envelopes e where e.case_id = c.id and e.state = 'signed')
    and (k.case_id is null or (k.closed_at is null and k.computed_rev < private.case_rev(c.id)))
    and not exists (select 1 from ops.jobs j where j.kind = 'work.closing' and j.key = c.id::text
                    and j.state = 'queued');
  return v;
end
$$;

-- cases.state is due for every case with no state, one whose facts moved after its state (its revision behind the
-- case's), and one whose state changes with time and whose instant came (next_change_at), each with no job waiting
-- (E: the hourly net; docs/PLANO.md 4.2, "um conferente de hora em hora").
create or replace function worker.reconcile_case_state() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  select count(private.enqueue('cases.state', c.id::text, c.org_id))::int into v
  from cases.cases c
  left join cases.case_state s on s.case_id = c.id
  where (s.case_id is null or s.next_change_at <= now() or s.computed_rev < private.case_rev(c.id))
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.state' and j.key = c.id::text and j.state = 'queued');
  return v;
end
$$;

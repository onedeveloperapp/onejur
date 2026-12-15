-- fin.decide_lines is due for every statement of open books done and never decided with no job for it (E: the hourly
-- net; the finish and the PDF's reading enqueue it in their transaction).
create or replace function worker.reconcile_decide_lines() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.decide_lines', s.id::text, s.org_id))::int
  from fin.statements s
  join fin.firm_settings f on f.org_id = s.org_id and f.opened_on is not null
  where s.status = 'done' and s.decided_at is null
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.decide_lines' and j.key = s.id::text)
$$;

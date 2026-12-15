-- fin.categorize_lines is due for every decided statement of open books with lines that wait and were never asked, with
-- no job of the AI's nor of the rule's for it (E: the hourly net; the rule's decision enqueues it in its transaction).
create or replace function worker.reconcile_categorize_lines() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.categorize_lines', s.id::text, s.org_id))::int
  from fin.statements s
  join fin.firm_settings f on f.org_id = s.org_id and f.opened_on is not null
  where s.status = 'done' and s.decided_at is not null
    and exists (select 1 from fin.statement_lines l
                where l.statement_id = s.id and l.state = 'pending' and not l.ai_asked and l.repeat_of is null
                  and l.undone_at is null)
    and not exists (select 1 from ops.jobs j
                    where j.kind in ('fin.categorize_lines', 'fin.decide_lines') and j.key = s.id::text)
$$;

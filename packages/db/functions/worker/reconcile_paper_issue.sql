-- docs.papers_issue is due for every paper being issued that has no job (E: the hourly net).
create or replace function worker.reconcile_paper_issue() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.papers_issue', x.id::text, x.org_id, '{}'::jsonb))::int
  from docs.case_papers x
  where x.state = 'issuing'
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.papers_issue' and j.key = x.id::text)
$$;

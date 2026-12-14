-- cases.contact_read is due for every answer about a client's contact not read, with no job (E: the hourly net).
create or replace function worker.reconcile_contact_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('cases.contact_read', a.id::text, a.org_id))::int
  from cases.answers a
  where a.person_id is not null and a.answer is not null and a.read_at is null
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.contact_read' and j.key = a.id::text)
$$;

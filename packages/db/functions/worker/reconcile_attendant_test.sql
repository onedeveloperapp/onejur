-- msg.attendant_test is due for every test still waiting that has no job (E: the hourly net). A person waits for the
-- answer: one asked more than ten minutes ago is closed as lost instead, and the person writes again.
create or replace function worker.reconcile_attendant_test() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update msg.attendant_tests t set status = 'failed', code = 'lost', finished_at = now()
  where t.status = 'waiting' and t.asked_at < now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.attendant_test' and j.key = t.id::text);
  select count(private.enqueue('msg.attendant_test', t.id::text, t.org_id, '{}'::jsonb))::int into v
  from msg.attendant_tests t
  where t.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.attendant_test' and j.key = t.id::text);
  return v;
end
$$;

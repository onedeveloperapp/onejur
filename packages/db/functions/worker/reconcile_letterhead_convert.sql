-- core.letterhead_convert is due for every letterhead still converting that has no job (E: the hourly net). The person
-- waits for the copy: one sent more than a day ago is closed as lost instead (unavailable), and the person sends it
-- again.
create or replace function worker.reconcile_letterhead_convert() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update core.firm_letterheads l set state = 'failed', problem = 'unavailable', updated_at = now()
  where l.state = 'converting' and l.updated_at < now() - interval '1 day'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.letterhead_convert' and j.key = l.org_id::text);
  select count(private.enqueue('core.letterhead_convert', l.org_id::text, l.org_id, '{}'::jsonb))::int into v
  from core.firm_letterheads l
  where l.state = 'converting'
    and not exists (select 1 from ops.jobs j where j.kind = 'core.letterhead_convert' and j.key = l.org_id::text);
  return v;
end
$$;

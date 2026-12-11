-- custody.code_expire is due for every batch's code past its two minutes with no job for it (I: at every tick).
create or replace function worker.reconcile_custody_code_expire() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('custody.code_expire', b.batch_id::text, b.org_id, '{}'::jsonb, b.expires_at))::int
  from custody.batch_codes b
  where b.expires_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'custody.code_expire' and j.key = b.batch_id::text)
$$;

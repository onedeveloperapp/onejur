-- custody.rekey is due when a token waits under a key older than the newest that sealed anything, with no job for that
-- version (E: once an hour, ops.reconcile). It catches a key the app sealed with before the worker saw it.
create or replace function worker.reconcile_custody_rekey() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('custody.rekey', v.newest::text, null, '{}'::jsonb, null))::int
  from (select max(s.key_version) as newest from custody.secrets s where s.scheme = 'vault') v
  where v.newest is not null
    and exists (select 1 from worker.vault_rewrap_pending(v.newest, 1))
    and not exists (select 1 from ops.jobs j where j.kind = 'custody.rekey' and j.key = v.newest::text)
$$;

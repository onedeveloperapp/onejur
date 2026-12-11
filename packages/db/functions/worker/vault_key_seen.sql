-- The worker starts with the newest version of VAULT_KEYS it holds (parity ID-058; docs/PLANO.md 4.5, line 100): when
-- a token waits under an older key, custody.rekey is enqueued for that version. Answers 1 when it enqueued, else 0.
create or replace function worker.vault_key_seen(p_key_version integer) returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('custody.rekey', p_key_version::text, null, '{}'::jsonb, null))::int
  where p_key_version between 1 and 9999
    and exists (select 1 from worker.vault_rewrap_pending(p_key_version, 1))
$$;

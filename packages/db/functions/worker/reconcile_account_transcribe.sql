-- cases.account_transcribe is due for every account being transcribed with no job for it (E: the hourly net).
create or replace function worker.reconcile_account_transcribe() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('cases.account_transcribe', a.id::text, a.org_id, '{}'::jsonb, now()))::int
  from cases.accounts a
  where a.state = 'transcribing'
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.account_transcribe' and j.key = a.id::text)
$$;

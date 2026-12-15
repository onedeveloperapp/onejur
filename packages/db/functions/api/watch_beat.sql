-- What the Vercel's watch asks every ten minutes (docs/PLANO.md 4.5, "A batida"; parity OP-052): the worker's last
-- beat, and nothing else. Answering at all is the database's half of the check.
create or replace function api.watch_beat() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('worker_at', (select b.at from ops.worker_beats b where b.process = 'worker'))
$$;

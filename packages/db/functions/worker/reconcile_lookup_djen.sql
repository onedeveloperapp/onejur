-- filing.lookup_djen is due for every lost filing its target names, with no job (I: at every tick).
create or replace function worker.reconcile_lookup_djen() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.lookup_djen', s.id::text, s.org_id))::int
  from filing.submissions s
  where s.state = 'unknown' and worker.lookup_djen_target(s.id) is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.lookup_djen' and j.key = s.id::text)
$$;

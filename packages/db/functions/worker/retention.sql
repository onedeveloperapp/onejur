-- The daily retention (parity OP-042; docs/PLANO.md 4.5), called by ops.retention: with no class (the schedule's run)
-- it enqueues one job per class that has a term and an eraser, so each runs, fails and is recorded on its own; with a
-- class, what is older than its term leaves, worked out from the data of the moment, and the run is recorded. Answers
-- how many jobs it enqueued, or how many rows left.
create or replace function worker.retention(p_class text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p ops.retention_policies;
  v_before timestamptz;
  v int;
begin
  if coalesce(p_class, '') = '' then
    select count(private.enqueue('ops.retention', x.class))::int into v
    from ops.retention_policies x
    where x.eraser is not null and x.keep is not null;
    return v;
  end if;
  select * into p from ops.retention_policies x where x.class = p_class;
  if not found or p.eraser is null or p.keep is null then
    return 0;
  end if;
  v_before := now() - p.keep;
  -- The eraser is a function the seed names and the cast checked; no person writes it.
  execute format('select %s($1)', p.eraser::oid::regproc) into v using v_before;
  insert into ops.retention_runs (class, before, erased) values (p.class, v_before, coalesce(v, 0));
  return coalesce(v, 0);
end
$$;

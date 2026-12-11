-- The nightly check of the setups (core.setup_reconcile; docs/PLANO.md 4.2): every firm's steps done and lines of what
-- waits brought up to their facts again (private.setup_refresh). The writes keep them right as they happen; what
-- changes with time alone (an invitation that expired takes the team's step back) and any trigger missed are found
-- here. Answers how many firms it went over.
create or replace function worker.setup_reconcile() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
  v int := 0;
begin
  for v_org in select f.id from core.firms f order by f.id loop
    perform private.setup_refresh(v_org);
    v := v + 1;
  end loop;
  return v;
end
$$;

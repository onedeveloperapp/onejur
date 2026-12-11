-- One usage event of the platform (parity OP-035), written by the command that does the thing, in its transaction: the
-- kind from the closed vocabulary, who did it (said by the command, else a person signed in, else OneJur), the module,
-- whether it is a test and where it came from, closed values all, never anyone's id, name, number or text (rule 7).
-- The firm it is told of says only whether this is a test (core.firm_entitlements.test_since) and is not kept.
-- The event never brings down the act it observes: a failure is counted as an alert for the operator and the act goes
-- on.
create or replace function private.usage_event(
  p_kind text,
  p_firm uuid default null,
  p_module text default null,
  p_source text default null,
  p_actor text default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  begin
    insert into analytics.usage_events (kind, actor, module_key, is_test, source)
    values (p_kind, coalesce(p_actor, case when auth.uid() is not null then 'pessoa' else 'onejur' end), p_module,
      exists (select 1 from core.firm_entitlements e where e.org_id = p_firm and e.test_since is not null), p_source);
  exception when others then
    perform private.alert_count('analytics', 'usage_event_failed', null);
  end;
end
$$;

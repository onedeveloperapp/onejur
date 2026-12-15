-- What fechamento-v1 decided of a case, stored (parity CA-012, TR-056): the worker writes it with the revision of the
-- facts it read and the rule's version; SQL checks only the shape (the table's checks). A case closes once: a row that
-- has its day is never written over, and a computation older than the one stored is not either. Returns whether it
-- was written.
create or replace function worker.closing_save(p_case uuid, p_closing jsonb, p_rev bigint) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_org uuid;
  v_written int;
begin
  select c.org_id into v_org from cases.cases c where c.id = p_case;
  if v_org is null then
    return false;
  end if;
  insert into cases.closings as k (case_id, org_id, signed_at, papers_at, closed_at, closed_on, rule_version,
                                   computed_rev, computed_at)
  values (p_case, v_org, (p_closing ->> 'signedAt')::timestamptz, (p_closing ->> 'papersAt')::timestamptz,
          (p_closing ->> 'closedAt')::timestamptz, (p_closing ->> 'closedOn')::date, p_closing ->> 'ruleVersion',
          coalesce(p_rev, 0), now())
  on conflict (case_id) do update set
    signed_at = excluded.signed_at, papers_at = excluded.papers_at, closed_at = excluded.closed_at,
    closed_on = excluded.closed_on, rule_version = excluded.rule_version, computed_rev = excluded.computed_rev,
    computed_at = excluded.computed_at
  where k.closed_at is null and k.computed_rev <= excluded.computed_rev;
  get diagnostics v_written = row_count;
  return v_written > 0;
end
$$;

-- The lines of ai.quota_high that no longer wait (parity IA-072): those of a month that ended, and those of a firm whose
-- share fell under 80% (its quota raised, or taken off). Run hourly by ai.quota_lines; a line opens in the step that
-- sums a run's cost (private.ai_quota_check), so nothing here opens one, and the hourly check of what waits keeps every
-- open line for this close (private.attention_ai_quota). Answers how many it closed.
create or replace function worker.ai_quota_lines()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_month text := to_char(date_trunc('month', private.brasilia_today()), 'YYYY-MM');
  v int;
begin
  with gone as (
    delete from ops.attention a
    where a.kind = 'ai.quota_high'
      and (a.subject_id <> v_month or coalesce(private.ai_quota_share(a.org_id), 0) < 80)
    returning 1
  )
  select count(*)::int into v from gone;
  return v;
end
$$;

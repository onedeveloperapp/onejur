-- What a screen asks to know whether to re-read a part (docs/PLANO.md 4.4): the firm's revision per topic, the case's
-- per topic when one is named, the platform's revision and whether the worker is late. Each revision is the counter
-- plus the log not folded yet, so it never goes back. An invoker under the policies: a request with the claims alone,
-- with no my_viewer, reads its own firm and nothing of another. The one schema the Data API exposes.
create or replace function live.my_marks(p_case uuid default null) returns jsonb
language sql stable
as $$
  with me as (select private.firm() as firm),
  firm_revs as (
    select topic, sum(rev)::bigint as rev from (
      select fm.topic, fm.rev from ops.firm_marks fm, me where fm.org_id = me.firm
      union all
      select ml.topic, count(*)::bigint from ops.mark_log ml, me where ml.org_id = me.firm group by ml.topic
    ) u group by topic
  ),
  case_revs as (
    select topic, sum(rev)::bigint as rev from (
      select cm.topic, cm.rev from ops.case_marks cm where p_case is not null and cm.case_id = p_case
      union all
      select ml.case_topic, count(*)::bigint from ops.mark_log ml
      where p_case is not null and ml.case_id = p_case group by ml.case_topic
    ) u group by topic
  )
  select jsonb_build_object(
    'firm', coalesce((select jsonb_object_agg(topic, rev) from firm_revs), '{}'::jsonb),
    'case', case when p_case is null then null else coalesce((select jsonb_object_agg(topic, rev) from case_revs), '{}'::jsonb) end,
    'platform', (select p.rev from ops.platform_rev p),
    'worker_late', private.worker_late()
  )
$$;

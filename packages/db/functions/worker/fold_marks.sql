-- The fold (docs/PLANO.md 4.2): for each dirty firm, in one transaction, it forgets that the firm is dirty, takes the
-- firm's log rows out and adds them into the counters, tells the firm's private Realtime channel which topics moved,
-- with ids and counters only, and asks the state of each case whose facts moved. A writer arriving meanwhile marks the
-- firm dirty again and notifies again, and its rows wait for the next fold. Called by the worker on "marcas" (after a
-- short wait to gather) and by every tick. Returns how many firms it folded.
create or replace function worker.fold_marks(p_limit int default 200) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid;
  v_folded int := 0;
  v_firm jsonb;
  v_cases jsonb;
begin
  for firm in select d.org_id from ops.dirty_firms d order by d.since limit p_limit for update skip locked loop
    delete from ops.dirty_firms where org_id = firm;
    with gone as (
      delete from ops.mark_log where org_id = firm returning case_id, topic, case_topic
    ),
    firm_counts as (
      select topic, count(*)::bigint as n from gone group by topic
    ),
    case_counts as (
      select case_id, case_topic as topic, count(*)::bigint as n from gone where case_id is not null group by 1, 2
    ),
    alive as (
      select exists (select 1 from core.firms f where f.id = firm) as yes
    ),
    up_firm as (
      insert into ops.firm_marks (org_id, topic, rev)
      select firm, c.topic, c.n from firm_counts c, alive where alive.yes
      on conflict (org_id, topic) do update set rev = ops.firm_marks.rev + excluded.rev
      returning topic, rev
    ),
    up_case as (
      insert into ops.case_marks (case_id, org_id, topic, rev)
      select c.case_id, firm, c.topic, c.n from case_counts c, alive where alive.yes
      on conflict (case_id, topic) do update set rev = ops.case_marks.rev + excluded.rev
      returning case_id, topic, rev
    )
    select
      (select jsonb_object_agg(topic, rev) from up_firm),
      (select jsonb_object_agg(case_id::text, t.topics) from (
        select case_id, jsonb_object_agg(topic, rev) as topics from up_case group by case_id
      ) t)
    into v_firm, v_cases;
    -- A case whose facts moved (any topic but its own top, which only its state writes) has its state computed again
    -- at once, so its top never says it is updating for longer than the worker takes (caso-10 of the review).
    perform private.enqueue('cases.state', e.key, firm)
    from jsonb_each(coalesce(v_cases, '{}'::jsonb)) e
    where exists (select 1 from jsonb_object_keys(e.value) t (topic) where t.topic <> 'topo');
    if v_firm is not null or v_cases is not null then
      perform realtime.send(
        jsonb_build_object('firm', coalesce(v_firm, '{}'::jsonb), 'cases', coalesce(v_cases, '{}'::jsonb)),
        'marks',
        'firm:' || firm::text,
        true
      );
    end if;
    v_folded := v_folded + 1;
  end loop;
  return v_folded;
end
$$;

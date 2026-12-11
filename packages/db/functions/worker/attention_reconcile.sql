-- The hourly check of what waits for a person (docs/PLANO.md 4.2), called by ops.attention_reconcile: with no kind
-- (the schedule's run) it enqueues one job per kind of attention that names a predicate, so each runs, fails and is
-- recorded on its own; with a kind, it compares the kind's rows with what its predicate says should be open, for every
-- firm at once, in one statement: it opens what is missing, closes what no longer waits and corrects what changed.
-- `since` is kept: a correction is not a new wait. The functions a line waits for are the row's when its predicate
-- names them (an approval waits for who its task named), else the kind's. Any correction means a command missed its
-- row, so the operator hears of it (alert attention_reconciled). Answers how many rows it opened, closed and corrected.
create or replace function worker.attention_reconcile(p_kind text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k ref.attention_kinds;
  v_opened int;
  v_closed int;
  v_corrected int;
  v int;
begin
  if coalesce(p_kind, '') = '' then
    select count(private.enqueue('ops.attention_reconcile', x.kind))::int into v
    from ref.attention_kinds x
    where x.predicate is not null;
    return v;
  end if;
  select * into k from ref.attention_kinds x where x.kind = p_kind;
  if not found or k.predicate is null then
    return 0;
  end if;
  -- The predicate is a function the domain's seed names and the cast checked; no person writes it.
  execute format($q$
    with due as materialized (select * from %s),
    opened as (
      insert into ops.attention (org_id, kind, subject_type, subject_id, case_id, for_user, for_functions, module_key,
                                 shows_from, due_at, late_at, detail)
      select d.org_id, $1, d.subject_type, d.subject_id, d.case_id, d.for_user, coalesce(d.for_functions, $2), $3,
             coalesce(d.shows_from, now()), d.due_at, d.late_at, coalesce(d.detail, '{}'::jsonb)
      from due d
      where not exists (
        select 1 from ops.attention a
        where a.org_id = d.org_id and a.kind = $1 and a.subject_type = d.subject_type and a.subject_id = d.subject_id
      )
      on conflict (org_id, kind, subject_type, subject_id) do nothing
      returning 1
    ),
    closed as (
      delete from ops.attention a
      where a.kind = $1
        and not exists (
          select 1 from due d
          where d.org_id = a.org_id and d.subject_type = a.subject_type and d.subject_id = a.subject_id
        )
      returning 1
    ),
    corrected as (
      update ops.attention a
      set case_id = d.case_id, for_user = d.for_user, for_functions = coalesce(d.for_functions, $2),
          shows_from = coalesce(d.shows_from, a.shows_from),
          due_at = d.due_at, late_at = d.late_at, detail = coalesce(d.detail, '{}'::jsonb)
      from due d
      where a.kind = $1 and a.org_id = d.org_id and a.subject_type = d.subject_type and a.subject_id = d.subject_id
        and (a.case_id, a.for_user, a.for_functions, a.shows_from, a.due_at, a.late_at, a.detail)
            is distinct from (d.case_id, d.for_user, coalesce(d.for_functions, $2), coalesce(d.shows_from, a.shows_from),
                              d.due_at, d.late_at, coalesce(d.detail, '{}'::jsonb))
      returning 1
    )
    select (select count(*) from opened)::int, (select count(*) from closed)::int, (select count(*) from corrected)::int
  $q$, k.predicate::text) into v_opened, v_closed, v_corrected
  using k.kind, k.for_functions, k.module_key;
  v := v_opened + v_closed + v_corrected;
  if v > 0 then
    perform private.alert_count('attention_reconciled', k.kind,
      format('abertas %s, fechadas %s, corrigidas %s', v_opened, v_closed, v_corrected));
  end if;
  return v;
end
$$;

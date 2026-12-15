-- fin.act_fee is due for every act of the last three days that owes the case's fee per act and has no bill nor job
-- (E: the hourly net, for an enqueue lost): a hearing held, or a way of appeal taken, of a case with a fee for it, of a
-- firm whose books are open. An act the rule refused (before the books, of the history) is asked again only within
-- those days.
create or replace function worker.reconcile_fin_act_fee() returns int
language sql volatile security definer set search_path = ''
as $$
  with acts as (
    select 'hearing:' || h.id::text as key, h.org_id
    from lawsuits.hearings h
    join fin.case_finance f on f.case_id = h.case_id and f.hearing_cents > 0
    where h.status = 'held' and h.reported_at > now() - interval '3 days'
      and private.finance_opened_on(h.org_id) is not null
    union all
    select 'appeal:' || j.id::text, j.org_id
    from lawsuits.judgment_paths j
    join fin.case_finance f on f.case_id = j.case_id and f.appeal_cents > 0
    where j.decided_option is not null and j.decided_option <> 'aceitar' and j.decided_at > now() - interval '3 days'
      and private.finance_opened_on(j.org_id) is not null
  )
  select count(private.enqueue('fin.act_fee', a.key, a.org_id, '{}'::jsonb))::int
  from acts a
  where not exists (select 1 from fin.bills b where b.org_id = a.org_id and b.origin_key = a.key)
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.act_fee' and j.key = a.key)
$$;

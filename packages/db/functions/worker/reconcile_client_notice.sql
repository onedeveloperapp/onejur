-- The safety net of msg.client_notice: an open case that owes a process notice and has no work waiting for it gets one,
-- at the moment the notice comes due (a person who got a phone, took SAIR back or a firm that accepted the risk of
-- WhatsApp Web are met here too).
create or replace function worker.reconcile_client_notice() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.client_notice', c.id::text, c.org_id, '{}'::jsonb, d.due))::int
  from cases.cases c
  cross join lateral (select min(x.due_at) as due from private.notice_candidates(c.id) x
                      where private.notice_blocker(c.org_id, x.wa_id) is null) d
  where c.stage not in ('closed', 'refused')
    and d.due is not null
    and (exists (select 1 from cases.needs n where n.case_id = c.id)
         or exists (select 1 from cases.answers a where a.case_id = c.id and a.answer is null))
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.client_notice' and j.key = c.id::text
                    and j.state in ('queued', 'running'))
$$;

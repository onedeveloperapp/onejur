-- What "Consumo da faixa" shows (parity ID-054, IA-006): the firm's seats filled now (its people and its open
-- invitations to join) beside what the plan allows, the share of the AI the plan includes used this month, and the
-- month's runs of the AI for the firm by task, counted, never their content, and never a task that runs in the shadow.
-- One row for a person of a firm at aal2, none otherwise; the numbers are now's, the daily measure is the bell's.
create or replace function api.usage_view()
returns table (people integer, invitations integer, seats_max integer, ai_share integer, ai_tasks jsonb)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*)::int from core.memberships m where m.org_id = e.org_id),
    (select count(*)::int from core.invitations i
     where i.org_id = e.org_id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
       and i.expires_at > now()),
    private.seats_max(e.org_id),
    private.ai_quota_share(e.org_id),
    coalesce((
      select jsonb_agg(jsonb_build_object('task', t.key, 'name', t.name, 'runs', r.runs, 'failed', r.failed)
                       order by r.runs desc, t.name)
      from (
        select x.task, count(*)::int as runs, count(*) filter (where x.status = 'failed')::int as failed
        from ai.runs x
        where x.org_id = e.org_id
          and x.started_at >= private.brasilia_start(date_trunc('month', private.brasilia_today())::date)
        group by x.task
      ) r
      join ai.tasks t on t.key = r.task and not t.shadow
    ), '[]'::jsonb)
  from core.firm_entitlements e
  where e.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
$$;

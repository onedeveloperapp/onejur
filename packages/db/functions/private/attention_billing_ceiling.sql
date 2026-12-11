-- The firms whose team filled the first share of the seats their plan allows (parity ID-054; usage_alert_percents,
-- 80), by the latest day measured (billing.usage_days): the one fact the daily measure (worker.usage_day) opens and
-- closes the line billing.ceiling by, and the hourly check reads, so the two never disagree.
create or replace function private.attention_billing_ceiling() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select u.org_id, 'limit', 'assentos_max', null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz,
         jsonb_build_object('used', u.people + u.invitations, 'max', u.seats_max,
           'share', floor((u.people + u.invitations) * 100.0 / u.seats_max)::int),
         null::core.firm_function[]
  from billing.usage_days u
  where u.day = (select max(d.day) from billing.usage_days d where d.org_id = u.org_id)
    and u.seats_max is not null
    and (u.people + u.invitations) * 100
        >= u.seats_max * coalesce(((select private.knobs()) -> 'usage_alert_percents' ->> 0)::int, 80)
$$;

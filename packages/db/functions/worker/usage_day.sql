-- The day's measure of what every firm uses of its tier (parity ID-054), for the daily job billing.usage_day, in one
-- statement per step: today's row of billing.usage_days for every firm (written again by a second run of the day),
-- the rows past 13 months taken out; then the line billing.ceiling opened for each firm whose seats reached the first
-- share of usage_alert_percents (80) and closed for those under it (private.attention_billing_ceiling); and the bell of who manages the firm and who
-- decides for it rung once a month at each share, for the seats and for the AI the plan includes. Answers how many
-- firms were measured.
create or replace function worker.usage_day() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_today date := private.brasilia_today();
  v_month text := to_char(private.brasilia_today(), 'YYYY-MM');
  v_percents int[] := coalesce(
    (select array_agg(x::int order by x::int) from jsonb_array_elements_text((select private.knobs()) -> 'usage_alert_percents') x),
    array[80, 100]);
  v_first int;
  v_measured int;
begin
  v_first := v_percents[1];
  insert into billing.usage_days as u (org_id, day, people, invitations, seats_max, measured_at)
  select e.org_id, v_today,
    (select count(*)::int from core.memberships m where m.org_id = e.org_id),
    (select count(*)::int from core.invitations i
     where i.org_id = e.org_id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
       and i.expires_at > now()),
    private.seats_max(e.org_id),
    now()
  from core.firm_entitlements e
  on conflict (org_id, day) do update set
    people = excluded.people, invitations = excluded.invitations, seats_max = excluded.seats_max,
    measured_at = excluded.measured_at;
  get diagnostics v_measured = row_count;
  delete from billing.usage_days where day < v_today - interval '13 months';

  -- The line waits while the measure says so, by the predicate the hourly check reads too.
  perform private.attention_open('billing.ceiling', d.org_id, d.subject_type, d.subject_id, p_detail => d.detail)
  from private.attention_billing_ceiling() d;
  perform private.attention_close(a.kind, a.org_id, a.subject_type, a.subject_id)
  from ops.attention a
  where a.kind = 'billing.ceiling'
    and not exists (select 1 from private.attention_billing_ceiling() d
                    where d.org_id = a.org_id and d.subject_type = a.subject_type and d.subject_id = a.subject_id);

  -- The bell, once a month at each share reached: for the seats, and for the AI the plan includes.
  perform private.notify(m.user_id, s.org_id, 'billing.ceiling', s.message_key,
    format('ceiling:%s:%s:%s', s.what, s.percent, v_month),
    jsonb_build_object('percent', s.percent, 'used', s.used, 'max', s.max), '/settings/plano')
  from (
    select u.org_id, 'assentos_max' as what, p.percent,
      case when p.percent >= 100 then 'escritorio.notice_seats_full' else 'escritorio.notice_seats_near' end as message_key,
      u.people + u.invitations as used, u.seats_max as max
    from billing.usage_days u
    cross join lateral (
      select max(x) as percent from unnest(v_percents) x where (u.people + u.invitations) * 100 >= u.seats_max * x
    ) p
    where u.day = v_today and u.seats_max is not null and p.percent is not null
    union all
    select e.org_id, 'ia_cota_mes_micros', p.percent,
      case when p.percent >= 100 then 'escritorio.notice_ai_full' else 'escritorio.notice_ai_near' end,
      q.share, 100
    from core.firm_entitlements e
    cross join lateral (select private.ai_quota_share(e.org_id) as share) q
    cross join lateral (select max(x) as percent from unnest(v_percents) x where q.share >= x) p
    where q.share is not null and p.percent is not null
  ) s
  join core.memberships m on m.org_id = s.org_id
    and (m.role in ('owner', 'admin') or m.firm_function = 'socio');
  return v_measured;
end
$$;

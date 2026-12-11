-- What a firm may, written again from what governs it (parity ID-048; docs/PLANO.md 4.2, E6): the subscription that
-- still holds its plan (an active or past due one first; one the operator suspended holds none, OP-032), else the operator's courtesy still running, else the floor
-- plan (floor_plan; the source says founding). The limits are copied from the plan and the modules kept; the row is
-- written only when something changed, so the mark cobranca moves only then. The next instant at which the answer
-- changes (the end of a paid time, of a grace, of a courtesy) is enqueued as billing.settle, which calls this again.
-- Returns the source.
create or replace function private.billing_settle(p_org uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  knobs jsonb := private.knobs();
  grace interval := make_interval(days => coalesce((knobs ->> 'billing_grace_days')::int, 7));
  s billing.subscriptions;
  c billing.courtesies;
  v_plan text;
  v_source text;
  v_until timestamptz;
  v_grace timestamptz;
  v_limits jsonb;
  v_next timestamptz;
begin
  perform 1 from core.firm_entitlements e where e.org_id = p_org for update;
  if not found then
    return 'no_firm';
  end if;

  select x.* into s
  from billing.subscriptions x
  where x.org_id = p_org and x.suspended_at is null and private.billing_plan_end(x, grace) > now()
  order by (x.status in ('active', 'past_due')) desc, private.billing_plan_end(x, grace) desc, x.created_at desc
  limit 1;

  if s.id is not null then
    v_plan := s.plan_key;
    v_source := 'subscription';
    v_until := private.brasilia_start(case when s.status = 'active' and s.cancel_at is not null then s.cancel_at
                                           else s.paid_through end);
    v_grace := private.billing_plan_end(s, grace);
    if v_grace <= v_until then
      v_grace := null;
    end if;
  else
    select x.* into c from billing.courtesies x where x.org_id = p_org and (x.until is null or x.until > now());
    if c.org_id is not null then
      v_plan := c.plan_key;
      v_source := 'courtesy';
      v_until := c.until;
    else
      v_plan := coalesce(knobs ->> 'floor_plan', knobs ->> 'founding_plan', 'cortesia');
      v_source := 'founding';
      v_until := null;
    end if;
    v_grace := null;
  end if;

  select p.limits into v_limits from billing.plans p where p.key = v_plan;
  if not found then
    raise exception 'plan_missing' using errcode = '22023', detail = v_plan;
  end if;

  update core.firm_entitlements e
  set plan_key = v_plan, source = v_source, limits = v_limits, valid_until = v_until, grace_until = v_grace,
      updated_at = now()
  where e.org_id = p_org
    and (e.plan_key, e.source, e.limits, e.valid_until, e.grace_until)
        is distinct from (v_plan, v_source, v_limits, v_until, v_grace);

  select min(z.at) into v_next
  from (
    select private.brasilia_start(x.paid_through) as at
    from billing.subscriptions x where x.org_id = p_org and x.paid_through is not null
    union all
    select private.billing_plan_end(x, grace) from billing.subscriptions x where x.org_id = p_org
    union all
    select x.until from billing.courtesies x where x.org_id = p_org
  ) z
  where z.at > now();
  if v_next is not null then
    -- A person enqueues for their own firm; the operator and the worker for none of theirs (private.enqueue).
    perform private.enqueue('billing.settle', p_org::text,
      case when auth.uid() is null or p_org = private.firm() then p_org end, '{}'::jsonb, v_next);
  end if;
  return v_source;
end
$$;

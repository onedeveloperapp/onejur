-- The account of one firm, for the operator's dossier (parity OP-008): the firm, what it may (the plan, the limits,
-- the modules, until when, the test mark, its simulators), its people with their account facts (role, function,
-- verified factors, registrations at the bar, confirmation, last sign-in, block, time zone, the news), its open
-- invitations and what it pays (the subscription and the courtesy). The account, never what the firm keeps (D43); no token, hash or text of a
-- term.
create or replace function admin.firm_account(p_firm uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_firm) then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  select jsonb_build_object(
    'id', f.id,
    'name', f.name,
    'created_at', f.created_at,
    'stand_ins_since', f.stand_ins_since,
    'entitlement', (
      select jsonb_build_object(
        'plan_key', e.plan_key, 'plan_name', p.name, 'source', e.source, 'limits', e.limits,
        'modules', to_jsonb(e.modules), 'valid_until', e.valid_until, 'grace_until', e.grace_until,
        'test_since', e.test_since
      )
      from core.firm_entitlements e join billing.plans p on p.key = e.plan_key
      where e.org_id = f.id
    ),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id,
        'name', pr.display_name,
        'email', u.email,
        'role', m.role,
        'function', m.firm_function,
        'joined_at', m.created_at,
        'factors', (select count(*) from auth.mfa_factors fa where fa.user_id = m.user_id and fa.status = 'verified'),
        'registrations', coalesce((
          select jsonb_agg(jsonb_build_object('uf', b.uf, 'number', b.number, 'kind', b.kind)
                           order by b.kind = 'principal' desc, b.uf)
          from core.bar_registrations b where b.user_id = m.user_id
        ), '[]'::jsonb),
        'confirmed', u.email_confirmed_at is not null,
        'last_sign_in_at', u.last_sign_in_at,
        'banned_until', case when u.banned_until > now() then u.banned_until end,
        'time_zone', coalesce(s.time_zone, 'America/Sao_Paulo'),
        'news_by_email', coalesce(s.news_by_email, true),
        'operator', exists (select 1 from ops.operators o where o.user_id = m.user_id and o.removed_at is null)
      ) order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, pr.display_name, m.user_id)
      from core.memberships m
      join core.profiles pr on pr.id = m.user_id
      join auth.users u on u.id = m.user_id
      left join core.person_settings s on s.user_id = m.user_id
      where m.org_id = f.id
    ), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'email', i.email, 'role', i.role, 'function', i.firm_function, 'expires_at', i.expires_at
      ) order by i.created_at desc)
      from core.invitations i
      where i.org_id = f.id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > now()
    ), '[]'::jsonb),
    -- Whether the firm lets the support in now (parity OP-018), so the dossier offers a visit only then.
    'support', (
      select jsonb_build_object('until', a.ends_at, 'granted_at', a.granted_at)
      from core.support_authorizations a
      where a.org_id = f.id and a.ended_at is null and a.ends_at > now()
    ),
    -- The support's last request to the firm (OP-019): when, and how it closed (granted, declined, replaced), or open.
    'support_request', (
      select jsonb_build_object('requested_at', r.requested_at, 'closed_at', r.closed_at, 'outcome', r.outcome)
      from ops.support_requests r
      where r.org_id = f.id
      order by r.requested_at desc
      limit 1
    ),
    -- What the firm pays (parity ID-056): its subscription at the provider and the operator's courtesy, never the
    -- provider's ids.
    'billing', jsonb_build_object(
      'subscription', (
        select jsonb_build_object('plan_key', s.plan_key, 'status', s.status, 'cycle', s.cycle, 'method', s.method,
                                  'value_cents', s.value_cents, 'paid_through', s.paid_through,
                                  'cancel_at', s.cancel_at, 'provider', s.provider, 'created_at', s.created_at,
                                  'suspended_at', s.suspended_at, 'suspended_note', s.suspended_note,
                                  'coupon_code', case when s.coupon_ended_at is null then s.coupon_code end)
        from billing.subscriptions s
        where s.org_id = f.id and s.status in ('checkout', 'active', 'past_due')
      ),
      'courtesy', (
        select jsonb_build_object('plan_key', c.plan_key, 'until', c.until, 'note', c.note, 'given_at', c.given_at)
        from billing.courtesies c
        where c.org_id = f.id
      )
    )
  ) into answer
  from core.firms f
  where f.id = p_firm;
  return answer;
end
$$;

-- The operator's overview (parity OP-004): the platform's numbers, counted at each read on purpose, since the operator
-- reads them seldom. Money is what the provider charges, so a subscription at the provider in memory (a rehearsal)
-- counts in no sum: the monthly revenue is the value sold of each live subscription (active or past due) brought to a
-- month, a yearly one divided by twelve, a courtesy counting nothing; what was received is the charges paid in the last
-- 30 days that were not returned. The counts of subscriptions take every one, as the list of firms does, so the warning
-- and the list it opens agree. A firm entered when someone of its team signed in in the last 7 days; a support visit is
-- the operator's own session, so it never counts. People are every account but the operators'; the accounts with no
-- firm are counted as their list counts them (an operator belongs to no firm, so it is among them). The requests to
-- delete an account that wait for an answer are a warning, with the nearest day (parity OP-A18).
create or replace function admin.platform_numbers() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'monthly_cents', (
      select coalesce(sum(case s.cycle when 'yearly' then round(s.value_cents / 12.0) else s.value_cents end), 0)::bigint
      from billing.subscriptions s where s.status in ('active', 'past_due') and s.provider <> 'fake'),
    'received_cents', (
      select coalesce(sum(i.value_cents), 0)::bigint
      from billing.invoices i join billing.subscriptions s on s.id = i.subscription_id
      where i.status = 'paid' and i.paid_on > today - 30 and s.provider <> 'fake'),
    'simulated', (select count(*) from billing.subscriptions s
                  where s.status in ('active', 'past_due') and s.provider = 'fake'),
    'active', (select count(*) from billing.subscriptions s where s.status = 'active'),
    'past_due', (select count(distinct s.org_id) from billing.subscriptions s where s.status = 'past_due'),
    'suspended', (select count(*) from billing.subscriptions s
                  where s.status in ('active', 'past_due') and s.suspended_at is not null),
    'firms', (select count(*) from core.firms),
    'firms_new', (select count(*) from core.firms f where f.created_at > now() - interval '30 days'),
    'firms_entered', (
      select count(distinct m.org_id) from core.memberships m join auth.users u on u.id = m.user_id
      where u.last_sign_in_at > now() - interval '7 days'),
    'people', (select count(*) from auth.users u
               where not exists (select 1 from ops.operators o where o.user_id = u.id and o.removed_at is null)),
    'people_new', (select count(*) from auth.users u
                   where u.created_at > now() - interval '30 days'
                     and not exists (select 1 from ops.operators o where o.user_id = u.id and o.removed_at is null)),
    'without_firm', (select count(*) from auth.users u
                     where not exists (select 1 from core.memberships m where m.user_id = u.id)),
    'invitations', (select count(*) from core.invitations i
                    where i.accepted_at is null and i.revoked_at is null and i.expires_at > now()),
    'data_requests', (select count(*) from core.person_data_requests q where q.state = 'open'),
    'data_due', (select min(q.due_at) from core.person_data_requests q where q.state = 'open')
  );
end
$$;

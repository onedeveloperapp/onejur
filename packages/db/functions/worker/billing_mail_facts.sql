-- What the e-mails of the subscription are written from (billing.subscription_active, billing.subscription_ended): the
-- address of the person it goes to, while they still manage the firm account, the firm's name, the plan by its name,
-- the cycle, the next charge (its day and value, the coupon's discount while it lasts), when it ended, and the plan the
-- firm has now, by its name, where it comes from and until when. Nothing for a person who no longer manages the firm.
create or replace function worker.billing_mail_facts(p_subscription uuid, p_user uuid)
returns table (email text, firm_name text, status text, plan_name text, cycle text, next_day date, next_cents int,
               ended_at timestamptz, now_plan text, now_source text, now_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select lower(u.email), f.name, s.status, p.name, s.cycle, s.paid_through,
         case
           when s.coupon_code is not null and s.coupon_ended_at is null
                and (s.coupon_charges is null
                     or (select count(*) from billing.invoices i where i.subscription_id = s.id and i.status = 'paid')
                        < s.coupon_charges)
           then s.value_cents
           else coalesce(s.list_cents, s.value_cents)
         end,
         s.ended_at, np.name, e.source, e.valid_until
  from billing.subscriptions s
  join core.firms f on f.id = s.org_id
  join billing.plans p on p.key = s.plan_key
  join core.memberships m on m.org_id = s.org_id and m.user_id = p_user and m.role in ('owner', 'admin')
  join auth.users u on u.id = p_user
  left join core.firm_entitlements e on e.org_id = s.org_id
  left join billing.plans np on np.key = e.plan_key
  where s.id = p_subscription
$$;

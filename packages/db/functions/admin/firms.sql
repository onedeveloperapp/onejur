-- The operator's list of firms (parity OP-005): a page of fifty, newest first, with the tiles that count the same flags
-- the rows carry, so a tile and the list it filters never disagree. A search matches every word typed against the
-- firm's name and its titular's name and e-mail. The account of a firm, never its content (D43): who belongs to it,
-- the plan, whether the team signs in, whether its subscription is past due. Filters: all, courtesy, subscription,
-- past_due (a subscription whose charge failed, the overview's warning opens it), ending (a subscription the firm
-- scheduled the end of), suspended (one the operator suspended), idle (nobody of the team signed in for 30 days),
-- test, stand_ins (its simulators on, never honoured in production). Each row says what the firm pays by the month and
-- what it paid in all, a rehearsal at the provider in memory counting nothing.
create or replace function admin.firms(p_filter text default 'all', p_search text default '', p_page integer default 1)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  filter text := coalesce(nullif(btrim(p_filter), ''), 'all');
  words text[] := array(
    select w from regexp_split_to_table(lower(btrim(coalesce(p_search, ''))), '\s+') w where w <> ''
  );
  page integer := greatest(coalesce(p_page, 1), 1);
  size constant integer := 50;
  answer jsonb;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if filter not in ('all', 'courtesy', 'subscription', 'past_due', 'ending', 'suspended', 'idle', 'test',
                    'stand_ins') then
    raise exception 'filter_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(p_search, '')) > 120 then
    raise exception 'search_invalid' using errcode = '22023';
  end if;
  with firm_rows as (
    select f.id, f.name, f.created_at,
           owner_profile.display_name as owner_name, owner_user.email as owner_email,
           (select count(*) from core.memberships m where m.org_id = f.id) as people,
           (select count(distinct b.user_id) from core.bar_registrations b
              join core.memberships m on m.user_id = b.user_id and m.org_id = f.id) as lawyers,
           (select count(*) from core.invitations i
              where i.org_id = f.id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
                and i.expires_at > now()) as open_invitations,
           (select max(u.last_sign_in_at) from core.memberships m join auth.users u on u.id = m.user_id
              where m.org_id = f.id) as last_sign_in_at,
           f.stand_ins_since, e.source, e.valid_until, e.test_since, e.modules, p.name as plan_name,
           coalesce(sub.status = 'past_due', false) as past_due,
           sub.cancel_at is not null as ending,
           sub.suspended_at is not null as suspended,
           sub.value_cents, sub.cycle, sub.paid_through, sub.cancel_at,
           (select coalesce(sum(i.value_cents), 0)::bigint
            from billing.invoices i join billing.subscriptions x on x.id = i.subscription_id
            where i.org_id = f.id and i.status = 'paid' and x.provider <> 'fake') as received_cents
    from core.firms f
    left join core.memberships owner_member on owner_member.org_id = f.id and owner_member.role = 'owner'
    left join core.profiles owner_profile on owner_profile.id = owner_member.user_id
    left join auth.users owner_user on owner_user.id = owner_member.user_id
    left join core.firm_entitlements e on e.org_id = f.id
    left join billing.plans p on p.key = e.plan_key
    left join billing.subscriptions sub on sub.org_id = f.id and sub.status in ('active', 'past_due')
  ),
  flagged as (
    select r.*,
           r.source in ('founding', 'courtesy') as courtesy,
           r.source = 'subscription' as subscription,
           coalesce(r.last_sign_in_at, r.created_at) < now() - interval '30 days' as idle,
           r.test_since is not null as test,
           r.stand_ins_since is not null as stand_ins
    from firm_rows r
    where (
      select bool_and(position(w in lower(concat_ws(' ', r.name, r.owner_name, r.owner_email))) > 0)
      from unnest(words) w
    ) is not false
  ),
  chosen as (
    select * from flagged x
    where case filter
      when 'courtesy' then x.courtesy
      when 'subscription' then x.subscription
      when 'past_due' then x.past_due
      when 'ending' then x.ending
      when 'suspended' then x.suspended
      when 'idle' then x.idle
      when 'test' then x.test
      when 'stand_ins' then x.stand_ins
      else true
    end
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
      'all', count(*),
      'courtesy', count(*) filter (where courtesy),
      'subscription', count(*) filter (where subscription),
      'past_due', count(*) filter (where past_due),
      'ending', count(*) filter (where ending),
      'suspended', count(*) filter (where suspended),
      'idle', count(*) filter (where idle),
      'test', count(*) filter (where test),
      'stand_ins', count(*) filter (where stand_ins)
    ) from flagged),
    'matching', (select count(*) from chosen),
    'page', page,
    'size', size,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'created_at', c.created_at,
        'owner_name', c.owner_name, 'owner_email', c.owner_email,
        'people', c.people, 'lawyers', c.lawyers, 'open_invitations', c.open_invitations,
        'last_sign_in_at', c.last_sign_in_at, 'plan_name', c.plan_name, 'source', c.source,
        'valid_until', c.valid_until, 'modules', to_jsonb(coalesce(c.modules, '{}')),
        'idle', c.idle, 'test', c.test, 'stand_ins', c.stand_ins, 'past_due', c.past_due, 'ending', c.ending,
        'suspended', c.suspended,
        'value_cents', c.value_cents, 'cycle', c.cycle, 'paid_through', c.paid_through, 'cancel_at', c.cancel_at,
        'received_cents', c.received_cents
      ) order by c.created_at desc, c.id)
      from (select * from chosen order by created_at desc, id offset (page - 1) * size limit size) c
    ), '[]'::jsonb)
  ) into answer;
  return answer;
end
$$;

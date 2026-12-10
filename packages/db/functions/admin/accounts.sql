-- The operator's list of the accounts with no firm (parity OP-006): those that neither founded nor joined one, a page
-- of fifty, newest first, each with when it was made, its last sign-in, whether its address is confirmed, a ban, the
-- operator role, its sign-in provider, its verified factors and the open invitations addressed to its e-mail. The
-- tiles count the same flags the rows carry. A search matches every word typed against the name and the e-mail.
-- The account, never content. Filters: all, waiting (an invitation waits for the address), never (never signed in),
-- operators.
create or replace function admin.accounts(p_filter text default 'all', p_search text default '', p_page integer default 1)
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
  if filter not in ('all', 'waiting', 'never', 'operators') then
    raise exception 'filter_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(p_search, '')) > 120 then
    raise exception 'search_invalid' using errcode = '22023';
  end if;
  with account_rows as (
    select u.id, p.display_name as name, lower(u.email) as email, u.created_at, u.last_sign_in_at,
           u.email_confirmed_at is not null as confirmed,
           case when u.banned_until > now() then u.banned_until end as banned_until,
           coalesce(u.raw_app_meta_data ->> 'provider', 'email') as provider,
           (select count(*) from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') as factors,
           exists (select 1 from ops.operators o where o.user_id = u.id and o.removed_at is null) as operator,
           (select count(*) from core.invitations i
              where i.email = lower(u.email) and i.accepted_at is null and i.revoked_at is null
                and i.expires_at > now()) as invitations
    from auth.users u
    left join core.profiles p on p.id = u.id
    where not exists (select 1 from core.memberships m where m.user_id = u.id)
  ),
  flagged as (
    select r.*, r.invitations > 0 as waiting, r.last_sign_in_at is null as never
    from account_rows r
    where (
      select bool_and(position(w in lower(concat_ws(' ', r.name, r.email))) > 0)
      from unnest(words) w
    ) is not false
  ),
  chosen as (
    select * from flagged x
    where case filter
      when 'waiting' then x.waiting
      when 'never' then x.never
      when 'operators' then x.operator
      else true
    end
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
      'all', count(*),
      'waiting', count(*) filter (where waiting),
      'never', count(*) filter (where never),
      'operators', count(*) filter (where operator)
    ) from flagged),
    'matching', (select count(*) from chosen),
    'page', page,
    'size', size,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', c.id, 'name', c.name, 'email', c.email, 'created_at', c.created_at,
        'last_sign_in_at', c.last_sign_in_at, 'confirmed', c.confirmed, 'banned_until', c.banned_until,
        'provider', c.provider, 'factors', c.factors, 'operator', c.operator, 'invitations', c.invitations,
        'me', c.id = auth.uid()
      ) order by c.created_at desc, c.id)
      from (select * from chosen order by created_at desc, id offset (page - 1) * size limit size) c
    ), '[]'::jsonb)
  ) into answer;
  return answer;
end
$$;

-- The operator's console of the trail of entries (parity OP-021, OP-022): fifty a page, newest first, read page by
-- page in the database. Each sign-in with the person's name and address, the address it came from, the browser's
-- agent and when that session passed the second factor; each support visit with the person visited, the firm, the
-- operator who opened it, its reason and its end. A person whose account was deleted keeps the rows, with no name
-- (the record of an access outlives the account until its month leaves). A search matches every word typed against
-- the name, the address, the IP, the agent, and for a visit the operator, the firm and the reason. Only the operator
-- at aal2.
create or replace function admin.access_events(p_search text default '', p_page integer default 1)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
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
  if char_length(coalesce(p_search, '')) > 120 then
    raise exception 'search_invalid' using errcode = '22023';
  end if;
  with entries as (
    select 'signin' as kind, s.created_at as at, s.id as seq, s.user_id, p.display_name as name,
           lower(u.email) as email, host(s.ip) as ip, s.user_agent as agent,
           case when s.aal <> 'aal1' then s.created_at else (
             select min(x.created_at) from ops.access_events x
             where x.session_id = s.session_id and x.user_id = s.user_id and x.event = 'factor'
           ) end as factor_at,
           null::text as operator_name, null::text as firm_name, null::text as reason,
           null::timestamptz as ended_at, null::timestamptz as ends_at
    from ops.access_events s
    left join core.profiles p on p.id = s.user_id
    left join auth.users u on u.id = s.user_id
    where s.event = 'signin'
    union all
    select 'visit', v.started_at, null, v.user_id, p.display_name, lower(u.email), null, null, null,
           o.display_name, f.name, v.reason, v.ended_at, v.ends_at
    from ops.support_visits v
    left join core.profiles p on p.id = v.user_id
    left join auth.users u on u.id = v.user_id
    left join core.profiles o on o.id = v.operator_id
    left join core.firms f on f.id = v.org_id
  ),
  chosen as (
    select * from entries x
    where (
      select bool_and(position(w in lower(concat_ws(' ', x.name, x.email, x.ip, x.agent, x.operator_name,
        x.firm_name, x.reason))) > 0)
      from unnest(words) w
    ) is not false
    order by x.at desc, x.seq desc nulls last
    offset (page - 1) * size limit size + 1
  )
  select jsonb_build_object(
    'page', page,
    'size', size,
    'more', (select count(*) from chosen) > size,
    'rows', coalesce((
      select jsonb_agg(
        case c.kind
          when 'signin' then jsonb_build_object(
            'kind', 'signin', 'at', c.at, 'user_id', c.user_id, 'name', c.name, 'email', c.email, 'ip', c.ip,
            'agent', c.agent, 'factor_at', c.factor_at)
          else jsonb_build_object(
            'kind', 'visit', 'at', c.at, 'user_id', c.user_id, 'name', c.name, 'email', c.email,
            'operator_name', c.operator_name, 'firm_name', c.firm_name, 'reason', c.reason,
            'ended_at', coalesce(c.ended_at, case when c.ends_at <= now() then c.ends_at end),
            'live', c.ended_at is null and c.ends_at > now())
        end
        order by c.at desc, c.seq desc nulls last)
      from (select * from chosen order by at desc, seq desc nulls last limit size) c
    ), '[]'::jsonb)
  ) into answer;
  return answer;
end
$$;

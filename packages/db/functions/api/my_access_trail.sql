-- The person's own trail (parity ID-014, OP-022), as Segurança reads it ("Atividade recente"): each sign-in with when,
-- the address, the browser's agent, when that session passed the second factor and whether it is the session reading
-- now; and each visit of the support to the account, with when it began and ended and its reason, never the
-- operator's name (D43). Newest first (two at one instant, the later written first), twenty a page; 'more' says another page exists. Any person in a session that
-- used the factor, with a firm or not.
create or replace function api.my_access_trail(p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  page integer := greatest(coalesce(p_page, 1), 1);
  size constant integer := 20;
  answer jsonb;
begin
  if me is null or not private.aal_ok() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  with entries as (
    select 'signin' as kind, s.created_at as at, s.id as seq, s.session_id, s.ip, s.user_agent,
           case when s.aal <> 'aal1' then s.created_at else (
             select min(f.created_at) from ops.access_events f
             where f.session_id = s.session_id and f.user_id = me and f.event = 'factor'
           ) end as factor_at,
           null::timestamptz as ended_at, null::timestamptz as ends_at, null::text as reason
    from ops.access_events s
    where s.user_id = me and s.event = 'signin'
    union all
    select 'visit', v.started_at, null, null, null, null, null, v.ended_at, v.ends_at, v.reason
    from ops.support_visits v
    where v.user_id = me
  ),
  chosen as (
    select * from entries order by at desc, seq desc nulls last offset (page - 1) * size limit size + 1
  )
  select jsonb_build_object(
    'page', page,
    'size', size,
    'more', (select count(*) from chosen) > size,
    'rows', coalesce((
      select jsonb_agg(
        case c.kind
          when 'signin' then jsonb_build_object(
            'kind', 'signin', 'at', c.at, 'ip', host(c.ip), 'agent', c.user_agent, 'factor_at', c.factor_at,
            'current', c.session_id = current_session)
          else jsonb_build_object(
            'kind', 'visit', 'at', c.at, 'ended_at', coalesce(c.ended_at, case when c.ends_at <= now() then c.ends_at end),
            'live', c.ended_at is null and c.ends_at > now(), 'reason', c.reason)
        end
        order by c.at desc, c.seq desc nulls last)
      from (select * from chosen order by at desc, seq desc nulls last limit size) c
    ), '[]'::jsonb)
  ) into answer;
  return answer;
end
$$;

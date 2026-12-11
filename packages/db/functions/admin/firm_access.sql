-- Who of a firm signs in and what they accepted (parity OP-008), a part of the dossier of its own: the entries of its
-- people in the last thirty days, each person's count and their last; the legal texts in force, each with how many of
-- its people accepted that version; and the last ten support visits, with the person, the operator and the reason.
create or replace function admin.firm_access(p_firm uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('name', x.name, 'count', x.n, 'last', x.last)
                       order by x.n desc, x.last desc nulls last, x.name)
      from (
        select coalesce(nullif(p.display_name, ''), u.email) as name, count(a.id) as n, max(a.created_at) as last
        from core.memberships m
        join auth.users u on u.id = m.user_id
        left join core.profiles p on p.id = m.user_id
        left join ops.access_events a on a.user_id = m.user_id and a.event = 'signin'
          and a.created_at > now() - interval '30 days'
        where m.org_id = p_firm
        group by m.user_id, p.display_name, u.email
      ) x
    ), '[]'::jsonb),
    'terms', coalesce((
      select jsonb_agg(jsonb_build_object('name', k.name, 'version', t.version, 'asked', k.asked, 'accepted', (
          select count(*) from core.memberships m
          where m.org_id = p_firm and exists (
            select 1 from core.consent_acceptances c
            where c.term_id = t.id and c.user_id = m.user_id and c.revoked_at is null))
        ) order by k.position)
      from core.consent_terms t join ref.consent_kinds k on k.key = t.key
      where t.retired_at is null and k.asked
    ), '[]'::jsonb),
    'people', (select count(*) from core.memberships m where m.org_id = p_firm),
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at', v.started_at, 'ended_at', coalesce(v.ended_at, case when v.ends_at <= now() then v.ends_at end),
        'person', v.person, 'operator', v.operator, 'reason', v.reason) order by v.started_at desc)
      from (
        select x.*, p.display_name as person, o.display_name as operator
        from ops.support_visits x
        left join core.profiles p on p.id = x.user_id
        left join core.profiles o on o.id = x.operator_id
        where x.org_id = p_firm
        order by x.started_at desc
        limit 10
      ) v
    ), '[]'::jsonb));
end
$$;

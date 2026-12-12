-- The lawyer and the free times OneJur offers for a meeting (parity AT-032): the lawyer who answers for the case, else
-- who has the most open cases of its area, else any sócio or advogado; the first of them with a free time, with up to
-- three of their next free times (from an hour from now on). Null when nobody has one.
create or replace function private.meeting_offer(p_org uuid, p_case uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c cases.cases;
  l record;
  v_times jsonb;
begin
  select * into c from cases.cases x where x.id = p_case and x.org_id = p_org;
  for l in
    select m.user_id, coalesce(p.display_name, '') as name, (m.user_id = c.responsible_id) as is_case_lawyer
    from core.memberships m
    join core.profiles p on p.id = m.user_id
    where m.org_id = p_org and m.firm_function in ('socio', 'advogado')
      and exists (select 1 from work.meeting_hours h where h.org_id = p_org and h.user_id = m.user_id)
    order by (m.user_id = c.responsible_id) desc nulls last,
             (select count(*) from cases.cases k where k.org_id = p_org and k.responsible_id = m.user_id
              and k.area_id is not distinct from c.area_id and k.stage not in ('closed', 'refused')) desc,
             p.display_name
  loop
    select jsonb_agg(jsonb_build_object('inicio', s.starts, 'fim', s.ends) order by s.starts) into v_times
    from private.meeting_free_slots(p_org, l.user_id, now() + interval '1 hour', 3,
                                    private.meeting_busy(p_org, l.user_id)) s;
    if v_times is not null then
      return jsonb_build_object('lawyer_id', l.user_id, 'lawyer', nullif(l.name, ''),
                                'is_case_lawyer', coalesce(l.is_case_lawyer, false), 'times', v_times);
    end if;
  end loop;
  return null;
end
$$;

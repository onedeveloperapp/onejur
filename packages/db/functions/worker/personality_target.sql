-- What the worker writes the firm's profile from, while a writing waits (parity ID-035): the firm's name and place, the
-- states it works in, its hours and how its clients arrive, its areas with what each covers, the profile before it
-- (the draft, else the approved one) and the words asked, and the site's address while OneJur never read it. Null
-- when no writing waits (another try finished it, or the firm is gone).
create or replace function worker.personality_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', f.id,
    'asked_by', w.asked_by,
    'change', w.requested_change,
    'firm', jsonb_strip_nulls(jsonb_build_object(
      'nome', f.name,
      'cidade', fp.city,
      'uf', fp.uf,
      'estados', to_jsonb(o.states),
      'como_os_clientes_chegam', to_jsonb(o.channels),
      'horario_de', to_char(o.hours_from, 'HH24:MI'),
      'horario_ate', to_char(o.hours_to, 'HH24:MI'),
      'aos_sabados', o.saturdays,
      'areas', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('area', a.name, 'cobre', l.covers))
                                 order by coalesce(l.position, 1000), a.name)
                from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
                where a.org_id = f.id and a.removed_at is null))),
    'current', (select jsonb_build_object('profile', p.profile, 'status', p.status)
                from core.firm_personalities p
                where p.org_id = f.id and p.status in ('draft', 'approved')
                order by (p.status = 'draft') desc, p.version desc
                limit 1),
    'site', case when fp.site_read_at is null then fp.site_url end)
  from core.personality_writings w
  join core.firms f on f.id = w.org_id
  left join core.firm_profile fp on fp.org_id = f.id
  left join core.firm_operation o on o.org_id = f.id
  where w.org_id = p_org and w.status = 'waiting'
$$;

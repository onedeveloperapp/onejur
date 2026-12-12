-- What OneJur's turn reads of the firm (msg.turn and the test phone; parity AT-019, AT-023, AT-025 to AT-029, AT-038):
-- its name, its areas with what each covers (its own, or a module's the firm has) and each one's published script, the
-- attendant's name and the areas colleagues take, how the firm treats its clients, its own words of the messages
-- OneJur writes, and how much it lets OneJur open a case alone.
create or replace function private.turn_firm(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p_org,
    'firm', (select f.name from core.firms f where f.id = p_org),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.name, 'cobre', l.covers,
                                                           'modulo', l.module_key,
                                                           -- The area's published script, for its triage (AT-029).
                                                           'script', (select jsonb_build_object('id', s.id, 'content', s.script)
                                                                      from core.area_scripts s
                                                                      where s.area_id = a.id and s.status = 'published'
                                                                        and l.module_key is null
                                                                      order by s.version desc limit 1))
                                              order by a.created_at)
                       from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
                       where a.org_id = p_org and a.removed_at is null
                         and (l.module_key is null or exists (select 1 from core.firm_modules m
                                                              where m.org_id = a.org_id and m.module_key = l.module_key))),
                      '[]'::jsonb),
    -- The attendant's name, and the areas the firm does not serve where it registered colleagues (AT-025, AT-028).
    'attendant', (select st.attendant_name from msg.settings st where st.org_id = p_org),
    'referable', coalesce((select jsonb_agg(jsonb_build_object(
                             'law_area', l.key, 'nome', l.name, 'cobre', l.covers,
                             'colegas', (select jsonb_agg(jsonb_build_object(
                                           'id', g.id, 'name', g.name, 'oab_uf', g.oab_uf, 'oab_number', g.oab_number,
                                           'city', g.city, 'phone', g.phone, 'email', g.email)
                                           order by g.position, g.created_at)
                                         from msg.colleague_areas x join msg.colleagues g on g.id = x.colleague_id
                                         where x.law_area = l.key and x.org_id = p_org and g.removed_at is null))
                             order by l.position)
                           from ref.law_areas l
                           where l.retired_at is null and l.module_key is null
                             and exists (select 1 from msg.colleague_areas x join msg.colleagues g on g.id = x.colleague_id
                                         where x.law_area = l.key and x.org_id = p_org and g.removed_at is null)
                             and not exists (select 1 from core.firm_areas a where a.org_id = p_org
                                             and a.removed_at is null and a.law_area = l.key)), '[]'::jsonb),
    'treatment', coalesce((select fp.profile ->> 'tratamento' from core.firm_personalities fp
                           where fp.org_id = p_org and fp.status = 'approved'), 'voce'),
    -- The firm's own words of the messages OneJur writes (AT-026): the text in force of each key that has one.
    'words', coalesce((select jsonb_object_agg(x.key, x.body) from (
        select distinct on (f.key) f.key, f.body from msg.firm_messages f
        where f.org_id = p_org order by f.key, f.version desc) x where x.body is not null), '{}'::jsonb),
    'open_case_mode', (select m.mode from private.autonomy_mode(p_org, 'open_case_from_chat') m))
$$;

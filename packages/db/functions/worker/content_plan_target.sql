-- What the rule conteudo-v1 reads to plan a firm's next two weeks (parity MK-041; mkt.content_plan): the day in
-- Brasília, how many pieces a week, the networks the firm gave, the days ahead that already hold a piece, and the ideas
-- of the areas it chose, most asked first, at most fourteen. Null when its Conteúdo is not set up.
create or replace function worker.content_plan_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id,
    'today', private.brasilia_today(),
    'per_week', s.per_week,
    'networks', to_jsonb(array_remove(array[case when s.instagram is not null then 'instagram' end,
                                            case when s.linkedin is not null then 'linkedin' end], null)),
    'taken', coalesce((select jsonb_agg(p.planned_on order by p.planned_on) from mkt.content_pieces p
                       where p.org_id = s.org_id and p.planned_on >= private.brasilia_today() and p.status <> 'fora'),
                      '[]'::jsonb),
    'ideas', coalesce((select jsonb_agg(jsonb_build_object('id', i.id) order by i.asked desc, i.created_at, i.id)
                       from (select p.id, p.asked, p.created_at from mkt.content_pieces p
                             where p.org_id = s.org_id and p.status = 'ideia'
                               and (p.area_id is null
                                    or p.area_id in (select a.area_id from private.content_areas(s.org_id) a))
                             order by p.asked desc, p.created_at, p.id limit 14) i), '[]'::jsonb))
  from mkt.settings s
  where s.org_id = p_org and s.content_since is not null
$$;

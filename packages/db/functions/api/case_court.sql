-- What a case has of the court (parity TB-032, TB-046): its publications, newest first, and its deadlines, open ones by
-- their day, with the lawsuits in court a deadline may be written for and the acts it may be of. Null for a case the reader cannot see.
create or replace function api.case_court(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
begin
  if firm is null or not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = firm) then
    return null;
  end if;
  return jsonb_build_object(
    'today', private.brasilia_today(),
    'lawsuits', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'cnj', l.cnj, 'court', l.court, 'kind', l.kind)
                                           order by l.created_at)
                          from lawsuits.lawsuits l where l.org_id = firm and l.case_id = p_case and l.cnj is not null),
                         '[]'::jsonb),
    'publications', coalesce((select jsonb_agg(private.publication_row(p) order by p.available_on desc, p.captured_at desc)
                              from (select x.* from lawsuits.publications x where x.org_id = firm and x.case_id = p_case
                                    order by x.available_on desc limit 50) p), '[]'::jsonb),
    'deadlines', coalesce((select jsonb_agg(private.deadline_row(d)
                                            order by d.status in ('done', 'cancelled'),
                                                     coalesce(d.confirmed_on, d.due_on) nulls last)
                           from lawsuits.deadlines d where d.org_id = firm and d.case_id = p_case
                             and d.status <> 'cancelled'), '[]'::jsonb),
    'acts', coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'days', a.days,
                                                          'counting', a.counting, 'kinds', to_jsonb(a.proceeding_kinds))
                                       order by a.position)
                      from ref.deadline_acts a where a.active), '[]'::jsonb),
    'can_triage', current_setting('app.visit', true) is distinct from 'on',
    'can_confirm', private.firm_function() in ('socio', 'controladoria')
                   and current_setting('app.visit', true) is distinct from 'on');
end
$$;

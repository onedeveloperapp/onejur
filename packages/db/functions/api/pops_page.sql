-- The firm's POPs for their page (parity TR-032): each with what pulls it, its acts, its steps, how many times it was
-- applied and to how many cases, and why it left use; the acts of the deadlines a POP may name; the people of the firm a
-- step may name; and whether the person writes POPs. Null for anybody outside the firm.
create or replace function api.pops_page() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id)
  select case when (select id from firm) is null then null else jsonb_build_object(
    'can_edit', private.decides() or private.firm_function() = 'controladoria',
    'pops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'trigger', p.trigger, 'acts', to_jsonb(p.acts), 'steps', p.steps,
        'archived_at', p.archived_at, 'archive_reason', p.archive_reason, 'updated_at', p.updated_at,
        'runs', (select count(*) from work.pop_runs r where r.pop_id = p.id and r.status = 'applied'),
        'cases', (select count(distinct r.case_id) from work.pop_runs r where r.pop_id = p.id and r.status = 'applied'))
        order by p.archived_at nulls first, lower(p.name), p.id)
      from work.pops p, firm where p.org_id = firm.id), '[]'::jsonb),
    'acts', coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name) order by a.position, a.slug)
                      from ref.deadline_acts a where a.active), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', nullif(btrim(pr.display_name), ''),
                                                            'function', m.firm_function)
                                         order by lower(coalesce(pr.display_name, '')), m.user_id)
                        from core.memberships m join core.profiles pr on pr.id = m.user_id, firm
                        where m.org_id = firm.id), '[]'::jsonb)
  ) end
$$;

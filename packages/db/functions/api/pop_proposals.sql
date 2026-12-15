-- What OneJur proposes on confirmed deadlines (parity TR-034; the canvas of 2026-12-03: OneJur proposes, a person
-- applies), for who works the deadlines: for each one of the firm still open and not answered, the POP in force of its
-- act, the event's days (the term's first day and its fatal day), its place and the court's calendar (for the backend
-- to count each step's day by the rule) and who each step would be of. A deadline whose act has no POP has none. Null
-- for anybody else.
create or replace function api.pop_proposals(p_deadlines uuid[]) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.court_reader() as id)
  select case when (select id from firm) is null then null else coalesce((
    select jsonb_agg(jsonb_build_object(
      'deadline_id', d.id, 'case_id', d.case_id,
      'starts_on', coalesce(d.count ->> 'startsOn', d.start_on::text), 'ends_on', d.confirmed_on::text,
      'today', private.brasilia_today()::text,
      'pop', jsonb_build_object('id', p.id, 'name', p.name, 'steps', p.steps),
      'owners', (
        select jsonb_agg(o.owner || jsonb_build_object('name', (select nullif(btrim(pr.display_name), '')
                                                                from core.profiles pr
                                                                where pr.id = (o.owner ->> 'owner')::uuid))
                         order by o.ordinality)
        from (select private.pop_step_owner(d.org_id, s.value, d.case_id, d.id, auth.uid()) as owner, s.ordinality
              from jsonb_array_elements(p.steps) with ordinality as s (value, ordinality)) o)
    ) || private.pop_place(d.case_id, d.lawsuit_id, coalesce((d.count ->> 'startsOn')::date, d.start_on), d.confirmed_on)
    order by d.confirmed_on, d.id)
    from lawsuits.deadlines d
    join lateral (
      select x.* from work.pops x
      where x.org_id = d.org_id and x.archived_at is null and x.trigger = 'deadline' and d.act = any (x.acts)
      order by x.updated_at desc limit 1
    ) p on true
    where d.org_id = (select id from firm) and d.id = any (coalesce(p_deadlines, '{}')) and d.status = 'open'
      and d.confirmed_on is not null and d.confirmed_on >= private.brasilia_today()
      and not exists (select 1 from work.pop_runs r where r.deadline_id = d.id)
  ), '[]'::jsonb) end
$$;

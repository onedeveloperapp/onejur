-- What applying a POP by hand counts its days from (parity TR-034, TR-037): the POP's steps, the event (a confirmed
-- deadline's term, else today), the floor of today, and the place and calendar of the deadline's lawsuit or of the case.
-- Read in the transaction of api.pop_apply, so the days are counted on what is applied. Null when the POP is not one the
-- firm may apply.
create or replace function api.pop_apply_target(p_pop uuid, p_case uuid, p_deadline uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id),
  d as (select x.* from lawsuits.deadlines x, firm where x.id = p_deadline and x.org_id = firm.id)
  select jsonb_build_object(
    'steps', p.steps,
    'starts_on', coalesce((select coalesce(d.count ->> 'startsOn', d.start_on::text) from d),
                          private.brasilia_today()::text),
    'ends_on', coalesce((select d.confirmed_on::text from d), private.brasilia_today()::text),
    'today', private.brasilia_today()::text
  ) || private.pop_place(coalesce((select d.case_id from d), p_case), (select d.lawsuit_id from d),
                         coalesce((select coalesce((d.count ->> 'startsOn')::date, d.start_on) from d),
                                  private.brasilia_today()),
                         coalesce((select d.confirmed_on from d), private.brasilia_today()))
  from work.pops p, firm
  where p.id = p_pop and p.org_id = firm.id and p.archived_at is null and p.trigger not in ('admission', 'exit')
$$;

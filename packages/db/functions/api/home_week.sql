-- The Hoje's cards of the week (parity TR-006), for who works the deadlines and the publications (sócio, advogado,
-- controladoria): the open deadlines due in the next 7 days by their internal day (the fatal one beside it), how many
-- and the first three; the publications OneJur triaged in the last 7 days and how many still owe a lawyer's
-- acknowledgement. Null for anyone else: a card whose source a person does not work is not drawn.
create or replace function api.home_week() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id),
  week as (
    select d.id, d.case_id, d.act, d.title, d.confirmed_on, d.due_on, coalesce(d.internal_on, d.confirmed_on, d.due_on) as urgent_on,
           (select c.number from cases.cases c where c.id = d.case_id) as case_number
    from lawsuits.deadlines d
    where d.org_id = (select id from firm) and d.status in ('open', 'to_confirm')
      and coalesce(d.internal_on, d.confirmed_on, d.due_on) between private.brasilia_today()
                                                                 and private.brasilia_today() + 7
  )
  select case when (select id from firm) is null
               or not (private.firm_function() = any (array['socio', 'advogado', 'controladoria']::core.firm_function[]))
    then null else jsonb_build_object(
    'deadlines', jsonb_build_object(
      'count', (select count(*)::int from week),
      'first', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'case_id', w.case_id, 'case_number', w.case_number,
                                                             'act', w.act, 'title', w.title, 'urgent_on', w.urgent_on,
                                                             'due_on', coalesce(w.confirmed_on, w.due_on))
                                          order by w.urgent_on, w.id)
                         from (select * from week order by urgent_on, id limit 3) w), '[]'::jsonb)),
    'publications', jsonb_build_object(
      'triaged', (select count(*)::int from lawsuits.publications p where p.org_id = (select id from firm)
                  and p.triaged_at >= now() - interval '7 days'),
      'acks', (select count(*)::int from lawsuits.publications p where p.org_id = (select id from firm) and p.ack_owed))
  ) end
$$;

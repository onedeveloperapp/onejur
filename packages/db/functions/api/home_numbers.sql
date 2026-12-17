-- The Hoje's numbers of a period (parity TR-003), each beside the same span just before it: the conversations the firm
-- answered (distinct conversations with an answer, never the count of answers), the median time OneJur and the team
-- took to answer (the waits closed in the period), who waits for the team now, the meetings booked and the new leads,
-- the cards of the Funil opened in the period by the rule the Funil and Resultados count (private.funnel_leads; MK-A13).
-- The firm's, never a person's. Null outside a firm.
create or replace function api.home_numbers(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id),
  spans as (
    select 'now' as span, p_from as a, p_to as b
    union all select 'before', p_from - (p_to - p_from), p_from
  ),
  counted as (
    select s.span,
      (select count(distinct m.conversation_id)::int from msg.messages m
       where m.org_id = (select id from firm) and m.direction = 'out' and m.state = 'sent'
         and m.created_at >= s.a and m.created_at < s.b) as answered,
      (select (percentile_cont(0.5) within group (order by extract(epoch from w.ended_at - w.started_at)))::int
       from msg.waits w where w.org_id = (select id from firm) and w.counted and w.ended_by = 'onejur'
         and w.ended_at >= s.a and w.ended_at < s.b) as alone_seconds,
      (select (percentile_cont(0.5) within group (order by extract(epoch from w.ended_at - w.started_at)))::int
       from msg.waits w where w.org_id = (select id from firm) and w.counted and w.ended_by = 'person'
         and w.ended_at >= s.a and w.ended_at < s.b) as team_seconds,
      (select count(*)::int from work.client_meetings k
       where k.org_id = (select id from firm) and k.booked_at >= s.a and k.booked_at < s.b) as meetings,
      (select count(*)::int from private.funnel_leads((select id from firm), s.a, s.b)) as leads
    from spans s
  )
  select case when (select id from firm) is null or p_to <= p_from then null else jsonb_build_object(
    'now', (select to_jsonb(c) - 'span' from counted c where c.span = 'now'),
    'before', (select to_jsonb(c) - 'span' from counted c where c.span = 'before'),
    'team_waiting', (select count(*)::int from msg.waits w where w.org_id = (select id from firm) and w.owner = 'team'
                     and w.ended_at is null and w.dropped_at is null)
  ) end
$$;

-- What OneJur reads of an area to find the subjects asked (parity MK-040; mkt.topics_read): the area, the 30 days, the
-- conversations of the area (by the subject OneJur read in them, or the Funil's card of the area) that had a message of
-- the person in those days, their last six texts each, newest first, 300 at most (an audio by its transcript), the
-- doubts the area's published script answers, and the ideas the area already has, so a subject asked again keeps its
-- idea. Null when the reading is no longer due.
create or replace function worker.topics_target(p_reading uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with r as (
    select t.*, private.brasilia_start(t.period_from) as from_at, private.brasilia_start(t.period_to + 1) as to_at
    from mkt.asked_topics t where t.id = p_reading and t.state = 'due'
  ), talks as (
    select distinct c.id
    from r
    join msg.conversations c on c.org_id = r.org_id and c.last_message_at >= r.from_at
    where exists (select 1 from msg.conversation_flow f
                  where f.conversation_id = c.id and f.subject_area_id = r.area_id)
       or exists (select 1 from mkt.funnel_cards k where k.conversation_id = c.id and k.area_id = r.area_id)
  ), asked as (
    select m.conversation_id, m.created_at, m.id,
           left(regexp_replace(coalesce(m.body, case when m.kind = 'audio' and m.transcript_state = 'ready'
                                                    then m.transcript end), '\s+', ' ', 'g'), 280) as body
    from talks t
    cross join r
    cross join lateral (
      select x.* from msg.messages x
      where x.conversation_id = t.id and x.direction = 'in' and x.author = 'client'
        and x.created_at >= r.from_at and x.created_at < r.to_at
        and char_length(btrim(coalesce(x.body, x.transcript, ''))) >= 8
      order by x.created_at desc, x.id desc limit 6) m
  )
  select jsonb_build_object(
    'org_id', r.org_id,
    'area', (select a.name from core.firm_areas a where a.id = r.area_id),
    'period_from', r.period_from,
    'period_to', r.period_to,
    'conversations', (select count(distinct q.conversation_id) from asked q),
    'questions', coalesce((select jsonb_agg(q.body order by q.created_at desc, q.id)
                           from (select * from asked where body is not null order by created_at desc, id limit 300) q),
                          '[]'::jsonb),
    'doubts', (select left(sc.script ->> 'duvidas', 4000) from core.area_scripts sc
               where sc.area_id = r.area_id and sc.status = 'published' order by sc.version desc limit 1),
    'ideas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.title, 'chave', p.topic_key)
                                        order by p.asked desc, p.id)
                       from (select * from mkt.content_pieces x
                             where x.org_id = r.org_id and x.area_id = r.area_id
                               and x.status not in ('publicado', 'fora')
                             order by x.asked desc, x.id limit 40) p), '[]'::jsonb))
  from r
$$;

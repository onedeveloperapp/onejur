-- The subjects the firm's site may write an article on (parity MK-059): of each area in use, the subjects of its latest
-- reading of the attendance's questions (mkt.asked_topics, 30 days), each with how many asked and up to three of the
-- questions; never one with an article (but a withdrawn one), nor one set aside, until it is asked more than it was
-- then. The most asked first.
create or replace function private.site_topics(p_org uuid)
returns table (area_id uuid, area_name text, topic_key text, title text, asked int, examples jsonb, read_to date)
language sql stable security definer set search_path = ''
as $$
  select y.area_id, y.area_name, y.topic_key, y.title, y.asked, y.examples, y.read_to
  from (
    select a.id as area_id, a.name as area_name, x.value ->> 'chave' as topic_key,
           btrim(x.value ->> 'titulo') as title,
           case when coalesce(x.value ->> 'perguntas', '') ~ '^[0-9]{1,5}$' then (x.value ->> 'perguntas')::int
                else 0 end as asked,
           case when jsonb_typeof(x.value -> 'exemplos') = 'array' then x.value -> 'exemplos'
                else '[]'::jsonb end as examples,
           t.period_to as read_to
    from core.firm_areas a
    cross join lateral (
      select r.period_to, r.subjects from mkt.asked_topics r
      where r.org_id = p_org and r.area_id = a.id and r.state = 'done'
      order by r.period_to desc limit 1
    ) t
    cross join lateral jsonb_array_elements(t.subjects) x
    where a.org_id = p_org and a.removed_at is null and jsonb_typeof(x.value) = 'object'
  ) y
  where coalesce(y.topic_key, '') ~ '^[a-z0-9-]{2,80}$'
    and char_length(coalesce(y.title, '')) between 3 and 160
    and not exists (select 1 from site.site_articles s
                    where s.org_id = p_org and s.area_id = y.area_id and s.topic_key = y.topic_key
                      and s.state <> 'withdrawn')
    and not exists (select 1 from site.topic_dismissals d
                    where d.org_id = p_org and d.area_id = y.area_id and d.topic_key = y.topic_key
                      and d.asked >= y.asked)
$$;

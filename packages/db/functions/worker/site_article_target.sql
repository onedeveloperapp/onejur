-- What OneJur reads to write an article of the firm's site (parity MK-059; site.article_write): the subject and how
-- many asked it, up to three of the questions as people wrote them, the area, the lawyer who signs, what the lawyer
-- asked to change and the text they returned, the firm's name and city. Null when nothing is owed.
create or replace function worker.site_article_target(p_article uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', a.org_id, 'id', a.id, 'question', a.question, 'asked', a.asked, 'asked_at', a.asked_at,
    'area', (select x.name from core.firm_areas x where x.id = a.area_id),
    'examples', coalesce((
      select case when jsonb_typeof(e.value -> 'exemplos') = 'array' then e.value -> 'exemplos' end
      from mkt.asked_topics r cross join lateral jsonb_array_elements(r.subjects) e
      where r.org_id = a.org_id and r.area_id = a.area_id and r.state = 'done' and e.value ->> 'chave' = a.topic_key
      order by r.period_to desc limit 1), '[]'::jsonb),
    'author', jsonb_build_object(
      'name', (select pr.display_name from core.profiles pr where pr.id = a.author_id),
      'registration', (select 'OAB/' || b.uf || ' ' || b.number from core.bar_registrations b
                       where b.user_id = a.author_id order by (b.kind = 'principal') desc, b.uf limit 1)),
    'return_note', a.return_note,
    'previous', case when a.answer is not null then jsonb_build_object(
      'title', a.title, 'description', a.description, 'answer', a.answer, 'sections', a.sections,
      'sources', a.sources) end,
    'firm', (select jsonb_build_object('name', f.name, 'city', p.city, 'state', p.uf)
             from core.firms f left join core.firm_profile p on p.org_id = f.id where f.id = a.org_id))
  from site.site_articles a
  where a.id = p_article and a.state in ('writing', 'failed')
$$;

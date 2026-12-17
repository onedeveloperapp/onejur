-- What OneJur wrote of an article of the firm's site (parity MK-059; site.article_write), mended by the copy rules and
-- checked by the OAB's rule, kept in the transaction that ends the job, only for what it was asked (p_asked_at). Its
-- address is made from its title once, never one another article of the firm has. It waits for the lawyer who signs,
-- told on their bell. p_output {title, description, answer, sections, sources, findings}; null when the AI never
-- wrote it. On OneJur's ledger. Answers what it did.
create or replace function worker.site_article_written(p_article uuid, p_asked_at timestamptz, p_output jsonb,
                                                       p_run uuid default null) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a site.site_articles;
  v_title text := regexp_replace(btrim(coalesce(p_output ->> 'title', '')), '\s+', ' ', 'g');
  v_description text := regexp_replace(btrim(coalesce(p_output ->> 'description', '')), '\s+', ' ', 'g');
  v_answer text := btrim(coalesce(p_output ->> 'answer', ''));
  v_sections jsonb := p_output -> 'sections';
  v_sources jsonb := p_output -> 'sources';
  v_findings jsonb := p_output -> 'findings';
  v_base text;
  v_slug text;
  n int := 1;
begin
  select * into a from site.site_articles x where x.id = p_article for update;
  if not found then
    return 'gone';
  end if;
  if a.state not in ('writing', 'failed') or a.asked_at is distinct from p_asked_at then
    return 'stale';
  end if;
  if p_output is null then
    update site.site_articles set state = 'failed', updated_at = now() where id = a.id;
    return 'failed';
  end if;
  if char_length(v_title) not between 5 and 110 or char_length(v_description) not between 1 and 155
     or char_length(v_answer) not between 20 and 3000
     or jsonb_typeof(v_sections) is distinct from 'array' or jsonb_array_length(v_sections) > 12
     or jsonb_typeof(v_sources) is distinct from 'array' or jsonb_array_length(v_sources) > 12
     or jsonb_typeof(v_findings) is distinct from 'array'
     or octet_length(v_sections::text) + octet_length(v_sources::text) > 40000
     or (v_title || v_description || v_answer || v_sections::text) ~ '[—–]' then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  v_slug := a.slug;
  if v_slug is null then
    v_base := btrim(left(private.site_slug(v_title), 56), '-');
    if char_length(v_base) < 2 then
      v_base := 'artigo';
    end if;
    v_slug := v_base;
    while exists (select 1 from site.site_articles x where x.org_id = a.org_id and x.id <> a.id and x.slug = v_slug
                  and x.withdrawn_at is null) loop
      n := n + 1;
      v_slug := v_base || '-' || n;
    end loop;
  end if;
  update site.site_articles
  set state = 'waiting', slug = v_slug, title = v_title, description = v_description, answer = v_answer,
      sections = v_sections, sources = v_sources, findings = v_findings, run_id = p_run, written_at = now(),
      updated_at = now()
  where id = a.id;
  perform private.record_work('site.article_written', a.org_id, null, 'site_article', a.id::text);
  perform private.notify(a.author_id, a.org_id, 'site', 'marketing.bell_site_article',
    'site.article:' || a.id::text || ':' || extract(epoch from now())::bigint::text,
    jsonb_build_object('title', v_title), '/marketing/site?artigo=' || a.id::text);
  perform private.site_attention(a.org_id);
  return 'waiting';
end
$$;

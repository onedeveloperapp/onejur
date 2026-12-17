-- The fingerprint of what an article of the firm's site says (parity MK-059): its title, description, answer, sections
-- and sources. The lawyer approves the very text they read, never one OneJur wrote again since.
create or replace function private.site_article_hash(p_article uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select md5(jsonb_build_array(a.title, a.description, a.answer, a.sections, a.sources)::text)
  from site.site_articles a where a.id = p_article
$$;

-- What OneJur reads to write a page of the firm's site (parity MK-056, MK-057; site.page_write): the page, what it has
-- (to rewrite one block or the whole page as a person asked), the request and since when, what the person said the
-- site should say, the firm's facts and the titles of the other pages. Null when nothing is owed: a page gone or
-- hidden, the privacy page, or one written with no request (a failed one is written again).
create or replace function worker.site_page_target(p_page uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', p.org_id, 'id', p.id, 'key', p.key, 'role', p.role, 'ref', p.ref, 'path', p.path, 'title', p.title,
    'description', p.description, 'head_by', p.head_by, 'content', p.content, 'asked_at', p.asked_at,
    'rewrite_block', p.rewrite_block, 'rewrite_request', p.rewrite_request, 'rewrite_at', p.rewrite_at,
    'note', s.note,
    'facts', private.site_facts(p.org_id),
    'others', coalesce((select jsonb_agg(jsonb_build_object('key', o.key, 'role', o.role, 'title', o.title,
                                                            'path', o.path))
                        from site.site_pages o
                        where o.org_id = p.org_id and o.id <> p.id and o.gone_at is null and o.hidden_at is null),
                       '[]'::jsonb))
  from site.site_pages p
  join site.sites s on s.org_id = p.org_id and s.build_asked_at is not null
  where p.id = p_page and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade'
    and (p.content_state in ('waiting', 'failed') or p.rewrite_request is not null)
$$;

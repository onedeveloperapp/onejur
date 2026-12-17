-- The facts of the firm's site for a person of the firm (parity MK-062: the preview drawn from them with the pages'
-- words, under a sandbox, never indexed), with the pages as they stand. Null for whoever is not of the firm.
create or replace function api.site_facts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.funnel_reader() is null then null else
    private.site_facts(private.funnel_reader()) || jsonb_build_object(
      'pages', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'key', p.key, 'role', p.role, 'ref', p.ref, 'path', p.path,
                                            'title', p.title, 'description', p.description, 'content', p.content,
                                            'hidden', p.hidden_at is not null))
        from site.site_pages p where p.org_id = private.funnel_reader() and p.gone_at is null), '[]'::jsonb)) end
$$;

-- A partner's or a lawyer's own card of the firm's site (parity MK-058; /settings/atuacao): whether the site was
-- asked, what they answered (with the title, the photo, the areas and when), whether they have a photo and a
-- registration at the bar, and the firm's areas to choose from. Null for whoever is not a partner or a lawyer of the
-- firm.
create or replace function api.site_member() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'asked', exists (select 1 from site.sites s where s.org_id = ms.org_id and s.build_asked_at is not null),
    'answer', case when m.agreed_at is not null and m.withdrawn_at is null then 'yes'
                   when m.withdrawn_at is not null then 'no' else 'none' end,
    'title', m.title, 'show_photo', coalesce(m.show_photo, false), 'area_ids', to_jsonb(coalesce(m.area_ids, '{}')),
    'agreed_at', m.agreed_at, 'withdrawn_at', m.withdrawn_at,
    'function', ms.firm_function,
    'has_photo', ms.photo_file_id is not null,
    'has_bar', exists (select 1 from core.bar_registrations b where b.user_id = ms.user_id),
    'visit', current_setting('app.visit', true) is not distinct from 'on',
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by lower(a.name), a.id)
                       from core.firm_areas a where a.org_id = ms.org_id and a.removed_at is null), '[]'::jsonb))
  from core.memberships ms
  left join site.site_members m on m.org_id = ms.org_id and m.user_id = ms.user_id
  where private.funnel_reader() is not null and ms.org_id = private.funnel_reader() and ms.user_id = auth.uid()
    and ms.firm_function in ('socio', 'advogado')
$$;

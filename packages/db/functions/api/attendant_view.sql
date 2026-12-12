-- The firm's attendant, for the Atendente page (parity AT-057, AT-025, AT-028): whether the reader sets it up, its name,
-- the number it answers on, the areas the firm serves, the areas it does not serve (the ones colleagues may take; never
-- a module's, which shows only where the firm has it, the owner's rule of 2026-12-05), the
-- colleagues with their areas and how many referrals each had, and the latest five referrals.
create or replace function api.attendant_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'manages', private.attendant_manager(),
    'name', (select s.attendant_name from msg.settings s where s.org_id = me.org_id),
    'firm', (select f.name from core.firms f where f.id = me.org_id),
    'number', (select jsonb_build_object('display_phone', n.display_phone, 'provider', n.provider)
               from msg.numbers n where n.org_id = me.org_id and n.state = 'active'),
    'served', coalesce((select jsonb_agg(jsonb_build_object('name', a.name, 'law_area', a.law_area) order by a.created_at)
                        from core.firm_areas a where a.org_id = me.org_id and a.removed_at is null), '[]'::jsonb),
    'unserved', coalesce((select jsonb_agg(jsonb_build_object('key', l.key, 'name', l.name) order by l.position)
                          from ref.law_areas l
                          where l.retired_at is null and l.module_key is null
                            and not exists (select 1 from core.firm_areas a where a.org_id = me.org_id
                                            and a.removed_at is null and a.law_area = l.key)), '[]'::jsonb),
    'colleagues', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', c.id, 'name', c.name, 'oab_uf', c.oab_uf, 'oab_number', c.oab_number,
                              'city', c.city, 'phone', c.phone, 'email', c.email,
                              'areas', coalesce((select jsonb_agg(x.law_area order by l.position)
                                                 from msg.colleague_areas x join ref.law_areas l on l.key = x.law_area
                                                 where x.colleague_id = c.id), '[]'::jsonb),
                              'referrals', (select count(*) from msg.referrals r where r.colleague_id = c.id))
                              order by c.position, c.created_at)
                            from msg.colleagues c where c.org_id = me.org_id and c.removed_at is null), '[]'::jsonb),
    'referrals', coalesce((select jsonb_agg(x.r order by x.at desc) from (
                             select r.created_at as at,
                                    jsonb_build_object('at', r.created_at, 'colleague', c.name, 'area', l.name,
                                                       'contact', coalesce(v.profile_name, v.wa_id),
                                                       'conversation', r.conversation_id) as r
                             from msg.referrals r
                             join msg.colleagues c on c.id = r.colleague_id
                             join ref.law_areas l on l.key = r.law_area
                             join msg.conversations v on v.id = r.conversation_id
                             where r.org_id = me.org_id
                             order by r.created_at desc limit 5) x), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;

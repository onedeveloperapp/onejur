-- How many conversations each view of the attendance holds (parity AT-048), over every conversation of the firm and
-- under the same filter, area, holder and search the list is read with (private.inbox_rows), so each view's count is
-- the size of its list; how many wait for the reader, the number the bell and the views say alike when nothing
-- narrows them; and the firm's areas, which the list's filter by area offers (only the firm's own, general first).
drop function if exists api.conversations_counts();
create or replace function api.conversations_counts(p_filter text default null, p_query text default null,
  p_area uuid default null, p_holder text default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'todas', count(r.id),
    'equipe', count(r.id) filter (where r.owes is not null),
    'onejur', count(r.id) filter (where r.holder = 'onejur'),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name), '[]'::jsonb)
              from core.firm_areas a where a.org_id = private.firm() and a.removed_at is null))
  from core.memberships me
  left join private.inbox_rows(p_filter, p_query, p_area, p_holder) r on true
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;

-- What the step "Roteiros" reads (parity ID-036), for a person of the firm at aal2: one row per own area of the firm
-- (served by no module), in the order the firm gave them: its name and what it covers where OneJur knows it; the
-- draft that waits, the version in force (the latest published), each with its number, its text and when; the
-- writing OneJur owes or the one that failed, with why; the papers the firm sent for it (their names), until the
-- writing reads them; how the firm's approved profile treats its clients, which the
-- conversations of example follow; and whether whoever reads may act on it (who manages the firm account).
drop function if exists api.area_scripts_view();
create or replace function api.area_scripts_view()
returns table (
  area_id uuid,
  name text,
  covers text,
  manages boolean,
  treatment text,
  draft jsonb,
  published jsonb,
  writing jsonb,
  papers jsonb
)
language sql stable security definer set search_path = ''
as $$
  select
    a.id,
    a.name,
    l.covers,
    m.role in ('owner', 'admin'),
    (select p.profile ->> 'tratamento' from core.firm_personalities p where p.org_id = a.org_id and p.status = 'approved'),
    (select jsonb_build_object('id', s.id, 'version', s.version, 'script', s.script,
                               'requested_change', s.requested_change, 'at', coalesce(s.edited_at, s.created_at))
     from core.area_scripts s where s.area_id = a.id and s.status = 'draft'),
    (select jsonb_build_object('id', s.id, 'version', s.version, 'script', s.script, 'at', s.published_at)
     from core.area_scripts s where s.area_id = a.id and s.status = 'published'
     order by s.version desc limit 1),
    (select jsonb_build_object('status', w.status, 'code', w.code, 'at', w.asked_at)
     from core.area_script_writings w where w.area_id = a.id),
    coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by p.added_at, f.id)
              from core.area_script_papers p join docs.files f on f.id = p.file_id
              where p.area_id = a.id), '[]'::jsonb)
  from core.memberships m
  join core.firm_areas a on a.org_id = m.org_id and a.removed_at is null
  left join ref.law_areas l on l.key = a.law_area
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok() and l.module_key is null
  order by a.created_at, a.name
$$;

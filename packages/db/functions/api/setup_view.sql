-- What the setups read (docs/PLANO.md F1; parity ID-027 to ID-029), one row for a person of a firm at aal2: whether
-- whoever reads manages the firm or decides for it, whether the firm's setup and their own were answered, when each
-- step of the firm became done (core.firm_setup), how the firm works, its areas, the areas of law it may choose (a
-- module's only where the firm has the module: 0361 of ONE), who signs for it, the most areas its plan allows, and
-- where its profile stands (ID-035): a draft to approve, a writing that failed, OneJur writing it, approved, or waiting
-- for the firm to say how it works; and where the scripts of its own areas stand (ID-036): a draft to check, a writing
-- that failed, OneJur writing one, an own area with none (one withdrawn), each with one in force, no own area at all
-- (the module's areas are set up in the module's setup), or waiting for the profile.
drop function if exists api.setup_view();
create or replace function api.setup_view()
returns table (
  manages boolean,
  decides boolean,
  firm_answered_at timestamptz,
  my_answered_at timestamptz,
  done jsonb,
  operation jsonb,
  areas jsonb,
  law_areas jsonb,
  signers uuid[],
  areas_max integer,
  profile_state text,
  scripts_state text
)
language sql stable security definer set search_path = ''
as $$
  select
    m.role in ('owner', 'admin'),
    m.role in ('owner', 'admin') or m.firm_function = 'socio',
    f.setup_answered_at,
    m.setup_answered_at,
    coalesce((select jsonb_object_agg(s.step, s.done_at) from core.firm_setup s where s.org_id = f.id), '{}'::jsonb),
    (select jsonb_build_object(
        'states', o.states, 'channels', o.channels, 'monthly_cases', o.monthly_cases,
        'hours_from', to_char(o.hours_from, 'HH24:MI'), 'hours_to', to_char(o.hours_to, 'HH24:MI'),
        'saturdays', o.saturdays, 'previous_system', o.previous_system, 'keeps_finance', o.keeps_finance,
        'answered_at', o.answered_at, 'works_alone', o.works_alone, 'controladoria', o.controladoria,
        'team_answered_at', o.team_answered_at)
     from core.firm_operation o where o.org_id = f.id),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'law_area', a.law_area, 'name', a.name, 'source', a.source)
                       order by a.created_at, a.name)
      from core.firm_areas a where a.org_id = f.id and a.removed_at is null
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('key', l.key, 'name', l.name, 'covers', l.covers, 'module', l.module_key)
                       order by l.position)
      from ref.law_areas l
      where l.retired_at is null
        and (l.module_key is null
             or exists (select 1 from core.firm_modules fm where fm.org_id = f.id and fm.module_key = l.module_key))
    ), '[]'::jsonb),
    coalesce((select array_agg(s.user_id order by s.chosen_at) from core.firm_signers s where s.org_id = f.id),
             '{}'::uuid[]),
    private.areas_max(f.id),
    case
      when exists (select 1 from core.personality_writings w where w.org_id = f.id and w.status = 'waiting')
        then 'writing'
      when exists (select 1 from core.firm_personalities p where p.org_id = f.id and p.status = 'draft')
        then 'draft'
      when exists (select 1 from core.firm_personalities p where p.org_id = f.id and p.status = 'approved')
        then 'approved'
      when exists (select 1 from core.personality_writings w where w.org_id = f.id and w.status = 'failed')
        then 'failed'
      else 'waits_operation'
    end,
    case
      when not exists (select 1 from core.firm_personalities p where p.org_id = f.id and p.status = 'approved')
        then 'waits_profile'
      when not exists (
        select 1 from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
        where a.org_id = f.id and a.removed_at is null and l.module_key is null)
        then 'none'
      when exists (
        select 1 from core.area_scripts s join core.firm_areas a on a.id = s.area_id and a.removed_at is null
        where s.org_id = f.id and s.status = 'draft')
        then 'draft'
      when exists (
        select 1 from core.area_script_writings w join core.firm_areas a on a.id = w.area_id and a.removed_at is null
        where w.org_id = f.id and w.status = 'failed')
        then 'failed'
      when exists (select 1 from core.area_script_writings w where w.org_id = f.id and w.status = 'waiting')
        then 'writing'
      when exists (
        select 1 from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
        where a.org_id = f.id and a.removed_at is null and l.module_key is null
          and not exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published'))
        then 'missing'
      else 'published'
    end
  from core.memberships m
  join core.firms f on f.id = m.org_id
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
$$;

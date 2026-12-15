-- Creates a closing goal (no p_goal) or changes one the firm has and nobody archived (parity TR-056), by who manages
-- the goals (a sócio, the controladoria, or who decides for a firm with no sócio) at aal2, never in a support visit:
-- the period (days of Brasília, at most a year), an area of the firm or none (every case), a kind of case of that
-- area's script or none, and how many closings it asks. On the record with what changed, never a person's data.
-- Refusals: not_allowed, goal_not_found, archived, area, case_type, period, target.
create or replace function api.gestao_goal_save(
  p_goal uuid,
  p_starts_on date,
  p_ends_on date,
  p_area uuid,
  p_case_type text,
  p_target int
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_type text := nullif(btrim(coalesce(p_case_type, '')), '');
  g work.closing_goals;
  v_id uuid;
begin
  if firm is null or not private.gestao_manages_goals() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on or p_ends_on - p_starts_on > 366 then
    raise exception 'period' using errcode = '22023';
  end if;
  if p_target is null or p_target not between 1 and 1000000 then
    raise exception 'target' using errcode = '22023';
  end if;
  if p_area is not null and not exists (select 1 from core.firm_areas a where a.id = p_area and a.org_id = firm
                                         and a.removed_at is null) then
    raise exception 'area' using errcode = '22023';
  end if;
  if v_type is not null and (
       p_area is null or char_length(v_type) > 80
       or not (exists (select 1 from jsonb_array_elements(private.gestao_area_types(p_area)) x where x ->> 'key' = v_type)
               or exists (select 1 from cases.cases c where c.org_id = firm and c.area_id = p_area
                            and c.case_type = v_type))) then
    raise exception 'case_type' using errcode = '22023';
  end if;
  if p_goal is null then
    insert into work.closing_goals (org_id, starts_on, ends_on, area_id, case_type, target, created_by, updated_by)
    values (firm, p_starts_on, p_ends_on, p_area, v_type, p_target, auth.uid(), auth.uid())
    returning id into v_id;
    perform private.record_audit('work.closing_goal_saved', firm, 'closing_goal', v_id::text,
      jsonb_build_object('created', true, 'target', p_target, 'by_area', p_area is not null,
                         'by_type', v_type is not null, 'days', p_ends_on - p_starts_on + 1));
    return v_id;
  end if;
  select * into g from work.closing_goals x where x.id = p_goal and x.org_id = firm for update;
  if not found then
    raise exception 'goal_not_found' using errcode = 'P0002';
  end if;
  if g.archived_at is not null then
    raise exception 'archived' using errcode = '22023';
  end if;
  update work.closing_goals set starts_on = p_starts_on, ends_on = p_ends_on, area_id = p_area, case_type = v_type,
    target = p_target, updated_by = auth.uid(), updated_at = now()
  where id = g.id;
  perform private.record_audit('work.closing_goal_saved', firm, 'closing_goal', g.id::text,
    jsonb_build_object('created', false, 'target', p_target, 'target_before', g.target,
                       'period_changed', (g.starts_on, g.ends_on) is distinct from (p_starts_on, p_ends_on),
                       'scope_changed', (g.area_id, g.case_type) is distinct from (p_area, v_type)));
  return g.id;
end
$$;

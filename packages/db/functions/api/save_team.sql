-- Who manages the firm account says whether the firm works alone and whether it has a controladoria (parity ID-027,
-- the step "Equipe"). Working alone takes the team's line off the list; with a team, the line stays until somebody
-- joins or is invited (private.setup_owed). On the record with the answers. Returns changed or unchanged.
create or replace function api.save_team(p_works_alone boolean, p_controladoria boolean) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  uid uuid := auth.uid();
  v_org uuid;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_works_alone is null then
    raise exception 'team_invalid' using errcode = '22023';
  end if;
  insert into core.firm_operation as o (org_id, works_alone, controladoria, team_answered_at, team_answered_by,
    updated_at)
  values (firm, p_works_alone, p_controladoria, now(), uid, now())
  on conflict (org_id) do update set
    works_alone = excluded.works_alone, controladoria = excluded.controladoria,
    team_answered_at = coalesce(o.team_answered_at, excluded.team_answered_at),
    team_answered_by = excluded.team_answered_by, updated_at = excluded.updated_at
  where (o.works_alone, o.controladoria) is distinct from (excluded.works_alone, excluded.controladoria)
     or o.team_answered_at is null
  returning o.org_id into v_org;
  if v_org is null then
    return 'unchanged';
  end if;
  perform private.record_audit('core.team_answered', firm, 'firm', firm::text,
    jsonb_build_object('alone', p_works_alone, 'controladoria', p_controladoria));
  return 'changed';
end
$$;

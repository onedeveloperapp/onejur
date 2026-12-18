-- A filing package asked for a lawsuit (parity TB-072): one in force per lawsuit, built again from the start when asked
-- again, for the lawsuit's system then (TB-A04); by a person, or by OneJur where the firm lets it (request_package) once the petition is issued. Only for a
-- lawsuit that is planned and checked, with no package that may be at the court. Returns the package.
create or replace function private.package_start(p_lawsuit uuid, p_alone boolean) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  k filing.packages;
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit for update;
  if not found or l.status <> 'planned' or l.confirmed_at is null then
    return null;
  end if;
  -- A lawsuit whose system was named before OneJur registered screens by itself gets its screen now (2026-12-18),
  -- its ways off until its rules are read.
  perform private.screen_system_ensure(l.court,
    coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, current_date)));
  select * into k from filing.packages x where x.lawsuit_id = l.id and x.status <> 'cancelled' for update;
  if k.id is not null then
    if exists (select 1 from filing.submissions s where s.package_id = k.id
               and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
      return k.id;
    end if;
    delete from filing.package_items where package_id = k.id;
    update filing.packages
    set status = 'building', built_for = null, holds = '{}', problems = '[]', failure = null, built_at = null,
        system = coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, current_date)),
        requested_by = case when p_alone then null else auth.uid() end, requested_alone = p_alone, updated_at = now()
    where id = k.id;
    v_id := k.id;
  else
    insert into filing.packages (org_id, lawsuit_id, case_id, system, requested_by, requested_alone)
    values (l.org_id, l.id, l.case_id,
            coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, current_date)),
            case when p_alone then null else auth.uid() end, p_alone)
    returning id into v_id;
  end if;
  if p_alone then
    perform private.record_work('filing.package_asked', l.org_id, l.case_id, 'package', v_id::text);
  end if;
  perform private.enqueue('filing.build_package', v_id::text, l.org_id);
  perform private.enqueue('cases.state', l.case_id::text, l.org_id);
  return v_id;
end
$$;

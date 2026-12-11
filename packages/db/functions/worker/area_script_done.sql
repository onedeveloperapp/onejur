-- What came of a writing of an area's script (parity ID-036), while it waits: a failure, or a script the rules for
-- everybody or its shape refuse (private.area_script_problem), fails the writing with its code; a script that passes
-- becomes the area's new draft (the draft before it discarded), the writing is gone, the papers it read are taken back
-- (a failure keeps them for the next try, within their purpose's days), and OneJur's work is recorded beside its event. Returns what came of it: drafted, failed, the refusal's code, or not_waiting.
create or replace function worker.area_script_done(
  p_area uuid,
  p_run uuid,
  p_ok boolean,
  p_code text,
  p_script jsonb
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w core.area_script_writings;
  v_problem text;
  v_version integer;
  v_id uuid;
begin
  select * into w from core.area_script_writings x where x.area_id = p_area and x.status = 'waiting' for update;
  if not found then
    return 'not_waiting';
  end if;
  v_problem := case when p_ok then private.area_script_problem(p_script) end;
  if not p_ok or v_problem is not null then
    update core.area_script_writings
    set status = 'failed', code = coalesce(v_problem, nullif(p_code, ''), 'failed'), finished_at = now()
    where area_id = p_area;
    return case when p_ok then v_problem else 'failed' end;
  end if;

  perform 1 from core.firm_areas a where a.id = p_area for update;
  update core.area_scripts set status = 'discarded' where area_id = p_area and status = 'draft';
  select coalesce(max(s.version), 0) + 1 into v_version from core.area_scripts s where s.area_id = p_area;
  insert into core.area_scripts (org_id, area_id, version, script, requested_change, run_id)
  values (w.org_id, p_area, v_version, p_script, w.requested_change,
          case when exists (select 1 from ai.runs r where r.id = p_run and r.org_id = w.org_id) then p_run end)
  returning id into v_id;
  delete from core.area_script_writings where area_id = p_area;
  perform private.area_script_papers_gone(p_area);
  perform private.record_work('core.area_script_written', w.org_id, null, 'area_script', v_id::text);
  perform private.record_audit('core.area_script_written', w.org_id, 'area_script', v_id::text,
    jsonb_build_object('area', p_area, 'version', v_version, 'change', w.requested_change is not null));
  return 'drafted';
end
$$;

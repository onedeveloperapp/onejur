-- What came of a writing of the firm's profile (parity ID-035), while it waits: the site marked read once OneJur
-- tried it, whatever it held (it is read once); a failure, or a profile the rules for everybody refuse
-- (private.personality_problem), fails the writing with its code; a profile that passes becomes the firm's new draft
-- (the draft before it superseded), the writing is gone, and OneJur's work is recorded beside its event. Returns what
-- came of it: drafted, failed, the refusal's code, or not_waiting.
create or replace function worker.personality_done(
  p_org uuid,
  p_run uuid,
  p_ok boolean,
  p_code text,
  p_profile jsonb,
  p_examples jsonb,
  p_site_tried boolean
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w core.personality_writings;
  v_problem text;
  v_version integer;
  v_id uuid;
begin
  select * into w from core.personality_writings x where x.org_id = p_org and x.status = 'waiting' for update;
  if not found then
    return 'not_waiting';
  end if;
  if coalesce(p_site_tried, false) then
    update core.firm_profile set site_read_at = now()
    where org_id = p_org and site_url is not null and site_read_at is null;
  end if;
  v_problem := case when p_ok then private.personality_problem(p_profile, p_examples) end;
  if not p_ok or v_problem is not null then
    update core.personality_writings
    set status = 'failed', code = coalesce(v_problem, nullif(p_code, ''), 'failed'), finished_at = now()
    where org_id = p_org;
    return case when p_ok then v_problem else 'failed' end;
  end if;

  update core.firm_personalities set status = 'superseded' where org_id = p_org and status = 'draft';
  select coalesce(max(p.version), 0) + 1 into v_version from core.firm_personalities p where p.org_id = p_org;
  insert into core.firm_personalities (org_id, version, profile, examples, requested_change, run_id)
  values (p_org, v_version, p_profile, p_examples, w.requested_change,
          case when exists (select 1 from ai.runs r where r.id = p_run and r.org_id = p_org) then p_run end)
  returning id into v_id;
  delete from core.personality_writings where org_id = p_org;
  perform private.record_work('core.personality_written', p_org, null, 'personality', v_id::text);
  perform private.record_audit('core.personality_written', p_org, 'personality', v_id::text,
    jsonb_build_object('version', v_version, 'change', w.requested_change is not null));
  return 'drafted';
end
$$;

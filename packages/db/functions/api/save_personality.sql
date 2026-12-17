-- The firm's profile as who manages the firm account wrote it over a version OneJur wrote or the one in force (parity
-- ID-035): it becomes the firm's profile at once, as a new version, and the draft and the profile before it are kept,
-- superseded. The examples are the base's, which OneJur wrote; the rules that hold for everybody check every text
-- (private.personality_problem), and the step names the text that breaks them before it sends. Only over the draft or
-- the profile in force, never while OneJur writes again. Never in a support visit. On the record with both versions.
create or replace function api.save_personality(p_version uuid, p_profile jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_base core.firm_personalities%rowtype;
  v_problem text;
  v_number integer;
  v_id uuid;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_base from core.firm_personalities p
  where p.id = p_version and p.org_id = v_firm and p.status in ('draft', 'approved')
  for update;
  if v_base.id is null then
    raise exception 'personality_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from core.personality_writings w where w.org_id = v_firm and w.status = 'waiting') then
    raise exception 'personality_writing' using errcode = '55000';
  end if;
  v_problem := private.personality_problem(p_profile, v_base.examples);
  if v_problem is not null then
    raise exception 'personality_%', v_problem using errcode = '22023';
  end if;
  update core.firm_personalities set status = 'superseded'
  where org_id = v_firm and status in ('draft', 'approved');
  select coalesce(max(p.version), 0) + 1 into v_number from core.firm_personalities p where p.org_id = v_firm;
  insert into core.firm_personalities (org_id, version, profile, examples, status, approved_by, approved_at)
  values (v_firm, v_number, p_profile, v_base.examples, 'approved', auth.uid(), now())
  returning id into v_id;
  perform private.record_audit('core.personality_edited', v_firm, 'personality', v_id::text,
    jsonb_build_object('version', v_number, 'over', v_base.version));
  -- As approving does: with the firm's profile in force, OneJur writes the first script of each own area (ID-036).
  perform private.area_scripts_first(v_firm, auth.uid());
  return 'saved';
end
$$;

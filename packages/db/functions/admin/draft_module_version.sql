-- The operator prepares the next version of a module with what is in force now (parity IA-025, IA-031), with a note of
-- 3 to 1000 characters on what changed; a draft there was is replaced. At aal2, audited. Returns the draft's number.
create or replace function admin.draft_module_version(p_module text, p_note text)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  v_next int;
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from ref.modules m where m.key = p_module) then
    raise exception 'module_unknown' using errcode = 'P0002';
  end if;
  if char_length(note) not between 3 and 1000 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module_version:' || p_module, 0));
  delete from ref.module_versions where module_key = p_module and status = 'draft';
  select coalesce(max(v.version), 0) + 1 into v_next from ref.module_versions v where v.module_key = p_module;
  insert into ref.module_versions (module_key, version, manifest, note, created_by)
  values (p_module, v_next, private.module_snapshot(p_module), note, auth.uid())
  returning id into v_id;
  perform private.record_audit('admin.module_version_drafted', null, 'module_version', v_id::text,
    jsonb_build_object('module', p_module, 'version', v_next));
  return v_next;
end
$$;

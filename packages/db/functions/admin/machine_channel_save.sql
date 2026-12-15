-- The operator keeps a court's channel for machines, the MNI (parity TB-009; the owner, 2026-12-15, D53): the
-- production address, the homologation's (the only one a run outside production reaches), its version, whether it is
-- open to OneJur, whether the court homologated it, whether it asks a fixed address, and the court's codes (classes,
-- subjects, localities, competences, judging bodies, types of document). A channel opens only with an address, and the
-- codes are an object of objects.
create or replace function admin.machine_channel_save(
  p_court text,
  p_system text,
  p_endpoint text,
  p_homologation_endpoint text,
  p_version text,
  p_enabled boolean,
  p_confirmed boolean,
  p_fixed_ip boolean,
  p_codes jsonb,
  p_note text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m ref.machine_channels;
  v_endpoint text := nullif(btrim(coalesce(p_endpoint, '')), '');
  v_test text := nullif(btrim(coalesce(p_homologation_endpoint, '')), '');
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into m from ref.machine_channels x where x.court = p_court and x.system = p_system and x.channel = 'mni'
  for update;
  if not found then
    raise exception 'channel_unknown' using errcode = 'P0002';
  end if;
  if coalesce(p_enabled, false) and v_endpoint is null then
    raise exception 'channel_needs_endpoint' using errcode = '22023';
  end if;
  if p_codes is null or jsonb_typeof(p_codes) <> 'object'
     or exists (select 1 from jsonb_each(p_codes) e where jsonb_typeof(e.value) <> 'object') then
    raise exception 'codes_invalid' using errcode = '22023';
  end if;
  begin
    update ref.machine_channels set endpoint = v_endpoint, homologation_endpoint = v_test,
      version = nullif(btrim(coalesce(p_version, '')), ''), enabled = coalesce(p_enabled, false),
      confirmed = coalesce(p_confirmed, false), fixed_ip = coalesce(p_fixed_ip, false), codes = p_codes,
      note = nullif(btrim(coalesce(p_note, '')), ''), updated_by = auth.uid(), updated_at = now()
    where court = p_court and system = p_system and channel = 'mni';
  exception when check_violation then
    raise exception 'channel_invalid' using errcode = '22023';
  end;
  perform private.record_audit('admin.machine_channel_saved', null, 'machine_channel', p_court || ':' || p_system,
    jsonb_build_object('enabled', coalesce(p_enabled, false), 'confirmed', coalesce(p_confirmed, false),
      'was_enabled', m.enabled, 'codes_changed', m.codes is distinct from p_codes));
end
$$;

-- Who manages the firm account starts giving the firm's MNI credential for a court whose channel is open to OneJur
-- (the owner, 2026-12-15, D53; parity TB-009, TB-A01), at aal2: a connection of the firm (`mni.<court>`), never of a
-- lawyer, under which the server then seals what the court granted (worker.mni_credential_store). Starting again for
-- the same court reuses the row, so a new credential replaces the old one. Returns the connection, the firm and the
-- firm's CNPJ on record, which an e-CNPJ must carry.
create or replace function api.mni_credential_begin(p_court text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me uuid := auth.uid();
  v_court text := upper(btrim(coalesce(p_court, '')));
  v_provider text;
  found_row core.connections;
  made uuid;
begin
  if me is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_court !~ '^[A-Z0-9]{2,8}$'
     or not exists (select 1 from ref.machine_channels m where m.court = v_court and m.channel = 'mni' and m.enabled) then
    raise exception 'channel_closed' using errcode = '22023';
  end if;
  v_provider := 'mni.' || lower(v_court);
  select * into found_row from core.connections c
  where c.org_id = firm and c.provider = v_provider and c.external_id is null and c.owner_id is null
  for update;
  if found_row.id is not null then
    made := found_row.id;
    update core.connections c
    set status = case when c.status in ('connected', 'error') then c.status else 'pending' end,
        connected_by = me, disconnected_by = null, disconnected_at = null
    where c.id = made;
  else
    insert into core.connections (org_id, provider, label, connected_by)
    values (firm, v_provider, 'MNI ' || v_court, me)
    returning id into made;
  end if;
  perform private.record_audit('mni.started', firm, 'connection', made::text,
    jsonb_build_object('court', v_court, 'again', found_row.id is not null));
  return jsonb_build_object('connection_id', made, 'org_id', firm,
    'cnpj', (select b.document from billing.billing_profiles b where b.org_id = firm and b.document ~ '^[0-9]{14}$'));
end
$$;

-- Who manages the firm account starts connecting an account of the firm at a vendor (parity ID-045), at aal2: returns
-- the connection the server then seals the vendor's token under (worker.vault_store), and whether it is new. Starting
-- again for the same account reuses its row (and its label, unless a new one is given), so a reconnection replaces the
-- token instead of adding an account. A lawyer's custody is never started here: each has its own door (ID-059,
-- ID-060), and their providers are refused; nor the firm's MNI credential, which has its own (D53). The signature
-- platform's stand-in (signature.simulador) only for a firm whose simulators the operator turned on (the user,
-- 2026-12-16).
create or replace function api.begin_connection(p_provider text, p_external_id text default null, p_label text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_external text := nullif(btrim(coalesce(p_external_id, '')), '');
  v_label text := left(nullif(btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g')), ''), 120);
  found_row core.connections;
  made uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_provider is null or p_provider !~ '^[a-z][a-z0-9_.-]{1,39}$' or p_provider ~ '^(psc|court|mni)[.]' then
    raise exception 'provider_invalid' using errcode = '22023';
  end if;
  if p_provider = 'signature.simulador' and not private.firm_stand_ins(firm) then
    raise exception 'simulator_off' using errcode = '42501';
  end if;
  if char_length(v_external) > 200 then
    raise exception 'external_invalid' using errcode = '22023';
  end if;
  select * into found_row from core.connections c
  where c.org_id = firm and c.provider = p_provider and c.external_id is not distinct from v_external
    and c.owner_id is null
  for update;
  if found_row.id is not null then
    made := found_row.id;
    update core.connections c
    set label = coalesce(v_label, c.label),
        status = case when c.status in ('connected', 'error') then c.status else 'pending' end,
        connected_by = auth.uid(), disconnected_by = null, disconnected_at = null
    where c.id = made;
  else
    insert into core.connections (org_id, provider, external_id, label, connected_by)
    values (firm, p_provider, v_external, coalesce(v_label, p_provider), auth.uid())
    returning id into made;
  end if;
  perform private.record_audit('core.connection_started', firm, 'connection', made::text,
    jsonb_strip_nulls(jsonb_build_object('provider', p_provider, 'external_id', v_external,
      'again', found_row.id is not null)));
  return jsonb_build_object('connection_id', made, 'org_id', firm,
    'outcome', case when found_row.id is null then 'started' else 'existing' end);
end
$$;

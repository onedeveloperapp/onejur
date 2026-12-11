-- A lawyer starts a custody of their own (parity ID-059, ID-060; the owner, 2026-10-14), at aal2: the authorization of
-- their cloud signature at a PSC (psc.<name>) or their login at a court's system (court.<court>.<system>). Only a sócio
-- or an advogado of the firm, and only for themself: nobody starts a custody for another person. Returns the
-- connection the server then seals under (worker.custody_store), and whether it is new; starting again for the same
-- PSC or court reuses the row, so a new authorization replaces the old one.
create or replace function api.begin_custody(p_custody text, p_provider text, p_label text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me uuid := auth.uid();
  v_label text := left(nullif(btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g')), ''), 120);
  found_row core.connections;
  made uuid;
begin
  if me is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_lawyer' using errcode = '42501';
  end if;
  if p_custody is null or p_custody not in ('cloud_signature', 'court_login') then
    raise exception 'custody_invalid' using errcode = '22023';
  end if;
  if p_provider is null
     or (p_custody = 'cloud_signature' and p_provider !~ '^psc[.][a-z0-9][a-z0-9_-]{1,30}$')
     or (p_custody = 'court_login' and p_provider !~ '^court[.][a-z0-9][a-z0-9_-]{1,15}[.][a-z0-9][a-z0-9_-]{1,15}$') then
    raise exception 'provider_invalid' using errcode = '22023';
  end if;
  select * into found_row from core.connections c
  where c.org_id = firm and c.provider = p_provider and c.external_id is null and c.owner_id = me
  for update;
  if found_row.id is not null then
    made := found_row.id;
    update core.connections c
    set label = coalesce(v_label, c.label),
        status = case when c.status in ('connected', 'error') then c.status else 'pending' end,
        connected_by = me, disconnected_by = null, disconnected_at = null, last_error = null
    where c.id = made;
  else
    insert into core.connections (org_id, provider, label, custody, owner_id, connected_by)
    values (firm, p_provider, coalesce(v_label, p_provider), p_custody, me, me)
    returning id into made;
  end if;
  perform private.record_audit('custody.started', firm, 'connection', made::text,
    jsonb_build_object('custody', p_custody, 'provider', p_provider, 'again', found_row.id is not null));
  return jsonb_build_object('connection_id', made, 'org_id', firm,
    'outcome', case when found_row.id is null then 'started' else 'existing' end);
end
$$;

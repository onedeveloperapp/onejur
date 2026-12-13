-- A sócio or an advogado retires a verified source of the firm, saying why (parity IA-051), at aal2 and never in a
-- support visit: the citation is blocked again in every piece that cites it, until a source of that key is saved anew.
create or replace function api.legal_source_retire(p_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 4 and 500 then
    raise exception 'retire_reason' using errcode = '22023';
  end if;
  update docs.legal_sources
  set retired_at = now(), retired_by = auth.uid(), retired_reason = v_reason, updated_at = now()
  where id = p_id and org_id = firm and retired_at is null;
  if not found then
    raise exception 'source_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('docs.legal_source_retired', firm, 'legal_source', p_id::text, '{}'::jsonb);
end
$$;

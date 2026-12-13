-- The operator retires a verified source of the platform, saying why (parity IA-054): the citation is blocked again
-- in every piece of a firm that has no source of its own of that key. Audited.
create or replace function admin.retire_platform_source(p_key text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 4 and 500 then
    raise exception 'retire_reason' using errcode = '22023';
  end if;
  update ref.legal_sources set retired_at = now(), retired_reason = v_reason, updated_at = now()
  where key = p_key and retired_at is null;
  if not found then
    raise exception 'source_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.platform_source_retired', null, 'platform_source', p_key, '{}'::jsonb);
end
$$;

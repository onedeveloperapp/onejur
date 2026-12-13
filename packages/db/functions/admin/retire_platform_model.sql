-- The operator retires a model of the platform (parity IA-054): no firm reads it or writes from it any more; a firm's
-- copy of it stays the firm's. Audited.
create or replace function admin.retire_platform_model(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update ref.models set retired_at = now(), is_default = false, updated_at = now()
  where id = p_id and retired_at is null;
  if not found then
    raise exception 'model_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.platform_model_retired', null, 'platform_model', p_id::text, '{}'::jsonb);
end
$$;

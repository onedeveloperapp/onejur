-- The operator retires a path OneJur learned at a system (parity TB-108, TB-093): the next filing there learns it
-- again, held at the court's summary for its lawyer's word.
create or replace function admin.screen_map_retire(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m ref.screen_maps;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update ref.screen_maps set status = 'retired', retired_at = now()
  where id = p_id and status <> 'retired' returning * into m;
  if m.id is null then
    raise exception 'map_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.screen_map_retired', null, 'screen_map', m.id::text,
    jsonb_build_object('system', m.system_key, 'version', m.version));
end
$$;

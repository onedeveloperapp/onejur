-- The path OneJur learned at a system while it filed a lawsuit there (parity TB-093; the owner of ONE, 2026-11-20:
-- OneJur learns the screens itself, never from a map a person sends): the system's one learning map is written over, or
-- made, as the platform's data, by fact names and the system's own codes only. A filing that followed the trusted path
-- learns nothing. True when kept.
create or replace function worker.screen_path_save(p_submission uuid, p_claim int, p_steps jsonb) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  v_key text;
  v_map uuid;
begin
  select * into s from filing.submissions x where x.id = p_submission for update;
  if not found or s.claims <> p_claim or not s.learning or jsonb_typeof(p_steps) <> 'array'
     or jsonb_array_length(p_steps) = 0 then
    return false;
  end if;
  v_key := private.screen_key_of((select b.system_key from filing.batches b where b.id = s.batch_id));
  if v_key is null then
    return false;
  end if;
  update ref.screen_maps set steps = p_steps, learned_from = s.id, learned_at = now()
  where system_key = v_key and status = 'learning' returning id into v_map;
  if v_map is null then
    insert into ref.screen_maps (system_key, version, steps, learned_from)
    values (v_key, coalesce((select max(m.version) from ref.screen_maps m where m.system_key = v_key), 0) + 1, p_steps,
            s.id)
    returning id into v_map;
  end if;
  update filing.submissions set map_id = v_map, updated_at = now() where id = s.id;
  return true;
end
$$;

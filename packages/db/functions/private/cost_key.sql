-- The id of a cost of marketing in a key of its work ("bill:<id>" or "entry:<id>"; mkt.cost_channel_propose); both
-- null when the key is not one.
create or replace function private.cost_key(p_key text, out kind text, out id uuid)
language plpgsql immutable parallel safe set search_path = ''
as $$
begin
  if split_part(coalesce(p_key, ''), ':', 1) in ('bill', 'entry')
     and split_part(p_key, ':', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    kind := split_part(p_key, ':', 1);
    id := split_part(p_key, ':', 2)::uuid;
  end if;
end
$$;

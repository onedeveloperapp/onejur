-- The predicate behind each kind of the setups (the hourly check of attention): for every firm at once, what
-- private.setup_owed says is owed of that kind, shown when it says.
create or replace function private.setup_due(p_kind text) returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select f.id, o.subject_type, o.subject_id, null::uuid, o.for_user, o.shows_from, null::timestamptz, null::timestamptz,
         '{}'::jsonb, null::core.firm_function[]
  from core.firms f
  cross join lateral private.setup_owed(f.id) o
  where o.kind = p_kind
$$;

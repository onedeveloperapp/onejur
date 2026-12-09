-- The platform's configuration in one value (docs/PLANO.md 4.2): read once per statement as (select private.knobs()),
-- never through one helper per number.
create or replace function private.knobs() returns jsonb
language sql stable
as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb) from ref.settings s
$$;

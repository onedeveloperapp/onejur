-- What the reading of a registration reads now (parity TB-023): the registration, the days still to read (from the day
-- after the last one read whole, or the setting's first days back for a new one, through today in Brasília) and how
-- many days one listing asks. Null when the registration or its person's place in the firm is gone.
create or replace function worker.djen_capture_target(p_registration uuid, p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'uf', b.uf, 'number', b.number,
    'since', coalesce(r.through + 1,
                      private.brasilia_today() - coalesce(((select private.knobs()) ->> 'djen_capture_first_days')::int, 30)),
    'until', private.brasilia_today(),
    'window_days', coalesce(((select private.knobs()) ->> 'djen_capture_window_days')::int, 7),
    'attempts', r.attempts)
  from lawsuits.djen_reads r
  join core.bar_registrations b on b.id = r.registration_id
  where r.registration_id = p_registration and r.org_id = p_org
    and exists (select 1 from core.memberships m where m.user_id = b.user_id and m.org_id = p_org)
$$;

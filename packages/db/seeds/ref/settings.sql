-- The platform's configuration (rule 4): written once, never over a value the operator has changed since.
-- alert_<kind>: how many in a window of 15 minutes make an alert to the operators (private.alerts_raise).
insert into ref.settings (key, value) values
  ('alert_app_failure', '5'::jsonb),
  ('alert_job_dead', '1'::jsonb)
on conflict (key) do nothing;
-- file_reservation_minutes: how long a reserved upload waits for its bytes; longer than the two hours a signed upload
-- address lives (UPLOAD_ADDRESS_SECONDS in @onejuri/storage), so no bytes arrive after the reservation is forgotten.
insert into ref.settings (key, value) values ('file_reservation_minutes', '125'::jsonb)
on conflict (key) do nothing;

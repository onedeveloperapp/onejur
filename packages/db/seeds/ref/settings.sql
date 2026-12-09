-- The platform's configuration (rule 4): written once, never over a value the operator has changed since.
-- alert_<kind>: how many in a window of 15 minutes make an alert to the operators (private.alerts_raise).
insert into ref.settings (key, value) values
  ('alert_app_failure', '5'::jsonb),
  ('alert_job_dead', '1'::jsonb)
on conflict (key) do nothing;

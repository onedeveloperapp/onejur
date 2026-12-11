-- The platform's configuration (rule 4): written once, never over a value the operator has changed since.
-- alert_<kind>: how many in a window of 15 minutes make an alert to the operators (private.alerts_raise).
insert into ref.settings (key, value) values
  ('alert_app_failure', '5'::jsonb),
  ('alert_job_dead', '1'::jsonb),
  ('alert_work_reconciled', '1'::jsonb),
  ('alert_attention_reconciled', '1'::jsonb)
on conflict (key) do nothing;
-- file_reservation_minutes: how long a reserved upload waits for its bytes; longer than the two hours a signed upload
-- address lives (UPLOAD_ADDRESS_SECONDS in @onejur/storage), so no bytes arrive after the reservation is forgotten.
insert into ref.settings (key, value) values ('file_reservation_minutes', '125'::jsonb)
on conflict (key) do nothing;
-- notice_reconcile_hours: how old a reserved e-mail notice whose job was lost may be for the hourly net to send it
-- (worker.reconcile_email_send); an older one is no longer the message that was due.
insert into ref.settings (key, value) values ('notice_reconcile_hours', '24'::jsonb)
on conflict (key) do nothing;
-- The invitations (parity ID-017, OP-001): how many days a firm's invitation and the operator's invitation to found a
-- firm stay open, and how many invitations a firm sends a day.
insert into ref.settings (key, value) values
  ('invitation_days', '7'::jsonb),
  ('founding_invitation_days', '30'::jsonb),
  ('invitations_per_day', '30'::jsonb)
on conflict (key) do nothing;
-- founding_plan: the plan a firm founded by the operator's invitation gets (D5), until a subscription or the operator
-- writes what it may again.
insert into ref.settings (key, value) values ('founding_plan', '"cortesia"'::jsonb)
on conflict (key) do nothing;

-- The support visit (parity OP-017, OP-018): how many minutes a visit lasts (at most 480, eight hours, whatever is
-- written here), and the longest time a firm may let the support in, in hours.
insert into ref.settings (key, value) values
  ('support_visit_minutes', '30'::jsonb),
  ('support_access_max_hours', '168'::jsonb)
on conflict (key) do nothing;

-- OneJur's own subscription (parity ID-048, ID-053; D6): the days a firm keeps its plan after a charge's day passes
-- unpaid; the hours a checkout waits for its first payment before it is abandoned (and the subscription ended at the
-- provider); and the plan of a firm with no subscription and no courtesy, until the owner gives the commercial terms
-- (D7) the same courtesy a founded firm gets.
insert into ref.settings (key, value) values
  ('billing_grace_days', '7'::jsonb),
  ('checkout_hours', '24'::jsonb),
  ('floor_plan', '"cortesia"'::jsonb),
  ('alert_billing', '1'::jsonb)
on conflict (key) do nothing;

-- The least a charge of the subscription may be once a coupon takes its part (the provider takes no charge under
-- R$ 5,00): a plan whose price with the coupon falls below it is not covered by that coupon.
insert into ref.settings (key, value) values
  ('billing_min_charge_cents', '500'::jsonb)
on conflict (key) do nothing;

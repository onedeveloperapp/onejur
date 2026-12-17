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

-- The AI layer (docs/PLANO.md 4.7; parity IA-006 to IA-008). ai_prices: dollars per million tokens of each model, the
-- input, the output, the cache's read and write (five minutes), a dearer price above a long context and dated
-- changes, with the page and the day they were read (rule 4; written afterwards only by the operator's command). A
-- model with no price here is unpriced, never free. ai_output_days: how long a run keeps its answer (D10). The
-- provider down and up again: one e-mail to the operators each time.
insert into ref.settings (key, value) values
  ('ai_prices', $json${"models": {
    "claude-opus-5-5": {"in": 4, "out": 20, "cacheRead": 0.2, "cacheWrite": 5,
      "source": "https://platform.claude.com/docs/en/about-claude/pricing", "checkedOn": "2026-12-11"},
    "claude-sonnet-5-5": {"in": 2, "out": 10, "cacheRead": 0.1, "cacheWrite": 2.5,
      "source": "https://platform.claude.com/docs/en/about-claude/pricing", "checkedOn": "2026-12-11"},
    "claude-haiku-5-5": {"in": 0.1, "out": 0.5, "cacheRead": 0.01, "cacheWrite": 0.125,
      "longContext": {"aboveTokensIn": 100000, "in": 0.5, "out": 2.5},
      "source": "https://platform.claude.com/docs/en/about-claude/pricing", "checkedOn": "2026-12-11"},
    "gemini-3.6-flash": {"in": 0.75, "out": 3.75, "changes": [{"from": "2027-01-01", "in": 1.5, "out": 7.5}],
      "source": "https://ai.google.dev/gemini-api/docs/pricing", "checkedOn": "2026-10-22"}
  }}$json$::jsonb),
  ('ai_output_days', '30'::jsonb),
  ('alert_ai_provider_down', '1'::jsonb),
  ('alert_ai_provider_up', '1'::jsonb)
on conflict (key) do nothing;

-- The reading of a document to start a registration (parity IA-064): how many a firm asks in a day of Brasília.
insert into ref.settings (key, value) values ('document_reads_per_day', '200'::jsonb)
on conflict (key) do nothing;

-- What a firm uses of its tier (parity ID-054): the shares of a ceiling, in percent, at which the bell of who manages
-- the firm rings (once a month each), the first of them also opening the line billing.ceiling.
insert into ref.settings (key, value) values ('usage_alert_percents', '[80, 100]'::jsonb)
on conflict (key) do nothing;

-- support: where OneJur's own support answers a firm (parity ID-069), {"whatsapp": "5562...", "email": "..."}, each
-- left out while the owner has not given it: the menu shows only what is here.
insert into ref.settings (key, value, is_public) values ('support', '{}'::jsonb, true)
on conflict (key) do nothing;

-- The person's rights over their data (parity ID-A13; D10): the days the operator has to answer a request, and the two
-- alerts about one (asked, and three days before its day).
insert into ref.settings (key, value) values
  ('person_request_days', '15'::jsonb),
  ('alert_deletion_asked', '1'::jsonb),
  ('alert_deletion_due', '1'::jsonb)
on conflict (key) do nothing;

-- The client's link (parity CA-063): how many days a link stays open once made.
insert into ref.settings (key, value) values ('client_link_days', '30'::jsonb)
on conflict (key) do nothing;

-- The documents of a case by the link (parity CA-037, CA-044, CA-071): how many files a link takes, how many days a
-- document that is not essential is waited for before the case goes on without it, and how many months old a proof
-- of address may be.
insert into ref.settings (key, value) values
  ('link_files_max', '60'::jsonb),
  ('dispensable_days', '7'::jsonb),
  ('address_proof_months', '3'::jsonb)
on conflict (key) do nothing;

-- import: the import of a portfolio (parity CA-086 to CA-091). max_rows, the most lines a batch holds; rows_per_call,
-- the most lines a call adds, writes or undoes (each call one short transaction); oldest_filed_on, the oldest day a
-- lawsuit is taken to be distributed on (an old system writes 01/01/1900 for none); days_kept, how long a batch never
-- written keeps its lines before OneJur forgets it.
insert into ref.settings (key, value) values
  ('import', '{"max_rows": 20000, "rows_per_call": 200, "oldest_filed_on": "1990-01-01", "days_kept": 7}'::jsonb)
on conflict (key) do nothing;

-- The client's account (parity CA-030 to CA-032): accounts_max, the most accounts a case takes; account_rounds, how many
-- times the order of the facts is written again when the client says it is wrong before a person of the firm reads it.
insert into ref.settings (key, value) values
  ('accounts_max', '20'::jsonb),
  ('account_rounds', '3'::jsonb)
on conflict (key) do nothing;

-- account_question_rounds: how many rounds of questions OneJur asks the client about what the account lacks before a
-- sócio or an advogado decides to go on without the answers (parity CA-032).
insert into ref.settings (key, value) values ('account_question_rounds', '3'::jsonb)
on conflict (key) do nothing;

-- The process notices to clients (parity AT-058; D55): daily_max, the most a firm sends in 24 hours; from_hour and
-- until_hour, the hours of the client's place they go in; again_days, the days after a refused document is asked again.
insert into ref.settings (key, value) values
  ('notices', '{"daily_max": 300, "from_hour": 8, "until_hour": 20, "again_days": 7}'::jsonb)
on conflict (key) do nothing;
-- The attendant's test phone (parity AT-038): the most answers a firm asks of it in an hour.
insert into ref.settings (key, value) values ('attendant_tests_per_hour', '120'::jsonb) on conflict (key) do nothing;
-- The firm's broadcasts (D35; AT-067): ask, whether the attendant asks for the authorization; send, whether broadcasts
-- may go out. Both off until the opinion on soliciting clients and the Meta app.
insert into ref.settings (key, value) values ('broadcasts', '{"ask": false, "send": false}'::jsonb)
on conflict (key) do nothing;
-- The suggested answer (AT-037): the most suggestions a firm asks in an hour.
insert into ref.settings (key, value) values ('suggestions_per_hour', '300'::jsonb) on conflict (key) do nothing;

-- The models of the library (parity IA-053): how many a firm keeps, and the longest text of one.
insert into ref.settings (key, value) values
  ('library_max_models', '40'::jsonb),
  ('library_max_body_chars', '150000'::jsonb)
on conflict (key) do nothing;

-- A model made from a document (parity IA-055): how many a firm asks a day of Brasília, and the most pages of a PDF.
insert into ref.settings (key, value) values
  ('model_imports_per_day', '20'::jsonb),
  ('model_import_pages', '30'::jsonb)
on conflict (key) do nothing;

-- The fee terms read from the firm's contract (parity FI-042): how many readings a firm gets a day of Brasília.
insert into ref.settings (key, value) values ('fee_terms_readings_per_day', '20'::jsonb)
on conflict (key) do nothing;

-- The small-claims court's ceiling, in minimum wages (Lei 9.099/1995, art. 3, I), counted for each claimant.
insert into ref.settings (key, value) values ('small_claims_minimum_wages', '40'::jsonb)
on conflict (key) do nothing;

-- The reading of the DJEN (parity TB-023, TB-024): how many days back a new registration is read, how many days one
-- listing asks, every how many hours a registration is read again, how many passing failures before the firm is told,
-- and after how many hours an acknowledgement owed is late.
insert into ref.settings (key, value) values
  ('djen_capture_first_days', '30'::jsonb),
  ('djen_capture_window_days', '7'::jsonb),
  ('djen_capture_hours', '6'::jsonb),
  ('djen_capture_attempts', '3'::jsonb),
  ('publication_ack_hours', '24'::jsonb)
on conflict (key) do nothing;

-- The filing package (parity TB-072): the longest name a file of a package gets, extension included.
insert into ref.settings (key, value) values ('filing_name_max', '80'::jsonb) on conflict (key) do nothing;
-- A package ready with no filing (parity TB-082): its lawyers are reminded after these days, at most these rounds.
insert into ref.settings (key, value) values ('filing_wait_days', '3'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('filing_wait_rounds', '3'::jsonb) on conflict (key) do nothing;
-- The DJEN watched and read by a lawsuit's number (parity TB-015, TB-030; the recommendation of D31).
insert into ref.settings (key, value) values ('djen_down_hours', '3'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('djen_history_months', '12'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('djen_history_month_cap', '200'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('djen_history_recent_days', '15'::jsonb) on conflict (key) do nothing;
-- The course of each lawsuit (parity TB-061): read or not, by which aggregator outside TJGO's Projudi ('none' until the
-- owner chooses one, D32), every how many days, and how many failures before a person is called.
insert into ref.settings (key, value) values ('court_tracking', '"on"'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('court_aggregator', '"none"'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('course_days', '7'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('course_retries', '3'::jsonb) on conflict (key) do nothing;
-- The DJEN capture's health in the operator's console (parity TB-015a): a registration not read for these hours is late.
insert into ref.settings (key, value) values ('djen_late_hours', '24'::jsonb) on conflict (key) do nothing;
-- The forensic calendars the operator owes (private.calendars_owed, parity TB-A05): from this month the next year's
-- calendar of a court with lawsuits in course is asked for too, and an unchecked year is told every these many days.
insert into ref.settings (key, value) values ('calendar_next_month', '11'::jsonb) on conflict (key) do nothing;
insert into ref.settings (key, value) values ('calendar_alert_days', '7'::jsonb) on conflict (key) do nothing;

-- The lines of the worker's look at the platform (worker.health_check, parity OP-052): the minutes due work may wait
-- in a lane and a process or a periodic kind may stay silent before an alert, and how far today's AI spend may pass a
-- usual day (the median of the 14 before) and a floor in dollars.
insert into ref.settings (key, value) values
  ('health_queue_minutes', '15'::jsonb),
  ('health_silent_minutes', '15'::jsonb),
  ('health_ai_factor', '3'::jsonb),
  ('health_ai_floor_usd', '5'::jsonb)
on conflict (key) do nothing;

-- The whole portfolio taken by who decides for the firm (parity TR-057, TB-060): per_day, how many times a day (in
-- Brasília) the firm begins it; page_rows, the rows of one page the browser reads; minutes, how long the pages of a
-- begun portfolio may be read; most_rows, the most rows a sheet may hold for a browser to write it.
insert into ref.settings (key, value)
values ('portfolio_export', '{"per_day": 3, "page_rows": 1000, "minutes": 60, "most_rows": 300000}'::jsonb)
on conflict (key) do nothing;

-- The copies outside the vendor (docs/PLANO.md 4.8; parity OP-033, PL-018): how many nights the bucket keeps each dump,
-- the largest dump (in MB) the monthly drill restores in memory before it takes a temporary disk instead, and the
-- failures of a copy or of a drill that make an alert to the operators (one each, private.alerts_raise).
insert into ref.settings (key, value) values
  ('backup_keep_nights', '30'::jsonb),
  ('drill_memory_mb', '1024'::jsonb),
  ('alert_backup_failed', '1'::jsonb),
  ('alert_drill_failed', '1'::jsonb)
on conflict (key) do nothing;
-- The lines of the project's metrics (worker.metrics_saved, read by the copies' process): the swap in use and the
-- memory still available, in percent; the connections in percent of their limit; the clients waiting for the pool.
insert into ref.settings (key, value) values
  ('health_swap_percent', '50'::jsonb),
  ('health_memory_percent', '10'::jsonb),
  ('health_connections_percent', '80'::jsonb),
  ('health_pool_waiting', '5'::jsonb)
on conflict (key) do nothing;
-- WhatsApp Web through the platform's OpenWA (the user, 2026-12-15): how long a number may stay offline before who
-- manages its firm is told (web_offline_minutes); the lines of the bell that also go to the person's own WhatsApp from
-- OneJur's number (team_whatsapp_keys, by their catalog key), and how many at most to one person in an hour.
insert into ref.settings (key, value) values
  ('web_offline_minutes', '15'::jsonb),
  ('team_whatsapp_keys', '["tribunais.bell.batch_code", "tribunais.bell.batch_stopped", "tribunais.bell.batch_confirm",
    "tribunais.bell.package_waits", "tribunais.bell.hearing_brief", "atendimento.bell_client_waits",
    "atendimento.bell_passed", "atendimento.bell_web_offline", "atendimento.bell_web_gone"]'::jsonb),
  ('team_whatsapp_per_hour', '6'::jsonb),
  ('alert_platform_whatsapp', '1'::jsonb)
on conflict (key) do nothing;

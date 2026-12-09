# attack-work · second red team for background work

Scope: decision 4, section 5 "Background", the capacity table, item 0.5, phase 3 of `REVIEW/design/final-design.md`.

Read on 2026-12-08 at commit 271778cd plus the work tree (four art files modified by another session, none read here).
Paths are under `C:/AppsProjects/one`. "Latest definition" is the highest-numbered migration that defines the function,
found by a scan of all 378 migration files (2,051 functions have one). What I could not check is marked UNVERIFIABLE
with what would settle it. PostgreSQL internals are stated from the documentation and source as I know them, not from
a run: each such line says so.

## Verdict

The direction holds: ask once, keep the claims, keep rule 6. The mechanism as written does not.

1. It assumes one question per sweep and a classification made from the SQL of the claims. At least 22 sweeps ask 2 to
   5 independent questions, and 9 sweeps make their own work in a separate call written in TypeScript before the claim.
2. It retires the hourly net after 30 days for exactly the sweeps whose question is inferred.
3. The claims with housekeeping are 27, not "about 22", and 2 of them belong to loops that stop claiming in phase 0,
   three phases before the housekeeping is split out.
4. "A read function (`*_owed`, `*_due`) is called as it is" is false for 7 of the 27 `_due` functions; 4 are claims.
5. The one call runs under an 8 s limit that today's means already reach (7.68 s at :00 and :30).
6. The schedule's memory needs more than a `last_run_at`.

One rule removes most of 1 to 4: a dry run that WROTE anything answers "due". Details and smallest fixes below.

## Q1. The first call of each of the 105 sweeps

Count confirmed: 105 sweeps (45 every 5 minutes, 14 every 10, 13 every 15, 9 every 30, 7 hourly, 17 daily), 55 with
`whileUsed`, 16 with `ai:` (my own parse of the arrays `lib/jobs/registry.ts:65-135` spreads).

First DATABASE call of each sweep (env gates before it cost no I/O and are noted apart):

| Kind of first call | Sweeps | Which |
|---|---|---|
| A. A database function whose arguments are none or literals | 89 | all not listed below |
| B. A database function with an argument computed in TypeScript | 2 | `agenda-digests` (`agenda_digests_owed(target_day, target_to, 3)` after `digestHour(now)`: a business day by `@flyee/rules`, 7 to 12 of Brasília; `lib/agenda/agenda.ts:749-753`, `lib/agenda/digest-work.ts:81-90`) and `weekly-digests` (`weekly_digests_owed(target_week, 3)`, Monday 7 to 12; `lib/firm/weekly-digest.ts:82-88`). Outside their hours they make no database call at all |
| C. A table read | 13 | `billing-cancellations` (`subscriptions`, with `new Date()` from TypeScript, `lib/billing-cancellation.ts:30-37`); `lawsuit-outcomes` (`movements`, then 3 more reads and `close_cases_by_one`, `lib/courts/outcome-work.ts:97,195`); `newsletter` (`newsletter_sends`); `site-domains` (`platform_settings`, then `claim_site_domains`); `site-pages`, `site-members`, `site-topics` (`firm_sites`, then one call PER SITE); `chatwoot-upkeep` (`wa_numbers`, then one read per firm); `piece-facts`, `publication-triage`, `publication-actions`, `finance-categorize` (`prompt_versions`: a readiness gate joined with the process's env keys; their work question is a claim with literal arguments); `court-tracking` (`platform_settings` for Projudi's hours, then `claim_proceeding_reads(target_sources := <from env>)`, `lib/courts/tracking-work.ts:42-50,61-68`) |
| D. No database question: a job | 1 | `backup` (`runBackup`, `lib/backup-jobs.ts`) |

So 89 of 105 start with a function a single SQL function could call with no argument computed in TypeScript, and 93
have a WORK question of that kind (the four `prompt_versions` gates included). 3 need a TypeScript value: the two
digests (a day or a week by a rule that is TypeScript) and court tracking (the list of sources from env keys).

**None of the 105 starts with a vendor call.** Every vendor poll sits behind a database question that carries the time:
the DJEN capture (`prepare_djen_captures`, then `claim_djen_captures`, due by `captured_at < now() - every_hours`,
0028:428), the DJEN history, the DJEN cases, the DJEN watch (`djen_probe_due`), court tracking (`next_read_at <= now()`),
flights (`claim_trip_watch`, `claim_flight_checks`), the site's domain check (`claim_site_domains`, `checked_at` older
than 9 minutes or a day), the site's diagnosis, the radar's sources (`radar_sources_due`), the signature poll
(`signature_envelopes_to_poll`), the WhatsApp profile, the AI health probe (`ai_providers_down` first). `work_due()`
needs nothing special for them, and the design is right that the claims answer with `now()`. What it cannot know is the
30 or so env gates in TypeScript (DJEN_CAPTURE, COURT_TRACKING and the aggregator's key, JURIMETRICS_CAPTURE, the AI
providers' keys, the e-mail key, the Chatwoot provider, FlightAware's key, SITES_ROOT, `aiPausedFor`): there it answers
"due", the sweep runs and returns "off". Harmless, but a permanent "disagreement" for the shadow.

What the table hides, and what breaks "one question per sweep":

1. **26 sweeps' first call is a write, not a question**: the work itself or its preparation. `ai-stale-runs`
   (`expire_stale_ai_runs`), `billing-maintenance`, `usage-meter` (`record_usage_day`), `case-drafts`
   (`approve_case_drafts_unattended(20)`), `vault-upkeep`, `lead-followups` (`settle_followups`), `meeting-reminders`
   (`reserve_meeting_reminders`), `files-upkeep`, `finance-series`, `finance-retention`, `finance-closing`, `djen-cases`
   (`prepare_djen_case_reads`), `market-reading` (`market_plan_captures`), `case-forecasts`, `purge-leads`,
   `template-imports` (`expire_template_imports`), `maintenance`, `content-plan` (`content_plan_due`), `djen-capture`
   (`prepare_djen_captures`), `publication-reading` (`settle_publication_readings`), `radar-court-numbers`,
   `site-diagnoses` (`queue_site_diagnoses`), `team-exits` (`end_team_accesses_due`), `whatsapp-scheduled`
   (`send_due_wa_messages`), `pax-retention`, `import-sweep`. The design's three classes have no place for them.
2. **At least 22 sweeps ask more than one independent question** (read in the code): `case-statements`
   (`claim_case_statements`, then `account_asks_owed`), `case-interviews` (3), `piece-facts` (the claim, then
   `piece_fact_messages_owed`), `case-drafts` (2), `signatures` (`claim_signature_envelopes`,
   `signature_envelopes_to_poll`, `signature_cancels_to_send`; `lib/signatures/jobs.ts`), `hearing-calendar`
   (`claim_hearing_syncs`, `claim_hearing_removals`), `djen-cases` (prepare, claim, `claim_deadline_lines_left`),
   `lead-followups` (2), `files-upkeep` (2), `files-copy` (2), `publication-reading` (3), `ai-health` (2),
   `template-imports` (2), `djen-capture` (2), `market-reading` (3), `chatwoot-mirror` (2), `chatwoot-upkeep` (2),
   `site-diagnoses` (2), `lawsuit-outcomes` (5), `maintenance` (2), `billing-maintenance` (2), `billing-term-end`
   (3 claims), `client-money` (2). The auditor's table gives 118 calls for the 81 sweeps due at :00 and :30, so the
   capacity table's "about 105 questions inside one call" is about 140 to 150.

## Q2. "A claim is tried inside a block that is rolled back"

What exists in the migrations (grep of all 378 files):

- `pg_notify` or `NOTIFY`: none. `pg_net` or `http` calls: none. Temporary tables: none. Session-level advisory locks:
  none (42 uses, all `pg_advisory_xact_lock`).
- `set_config`: 220 uses, all transaction-local, 5 keys (`one.system_case` 202, `one.draft_approval`,
  `one.draft_return`, `one.marking_leg`, `one.case_export_page`). The 25 latest definitions that set one all reset it in
  the same function, and a name-based call-graph scan finds none reachable from a `claim_`, `expire_`, `settle_`,
  `reserve_` or `_due` function. A subtransaction's rollback restores a local setting [PostgreSQL, not run]. Sound.
- Sequences: 6 identity columns (`product_events`, `lead_submissions`, `task_events`, `candidate_events`,
  `funnel_card_events`, `lead_followup_marks`). `settle_followups` (0356:750) inserts into two. A rolled-back dry run
  leaves gaps. Harmless.
- Transaction-level advisory locks in the family: `reserve_client_notices` (0351:546, per firm),
  `reserve_bill_reminders` (0321:393, per firm), `reserve_passenger_welcome` (0220:724). Released when the
  subtransaction that took them is rolled back [PostgreSQL: a lock taken after a savepoint is released when the
  savepoint is rolled back to; not run]. While a dry run holds one, a real `reserve_client_notices` of the same firm made
  by `soon()` (`settleFirmNotices`, `lib/notices/work.ts`) waits for the dry run's length: milliseconds.
- `now()` is the transaction's start: every question of one `work_due()` call sees the same instant. Harmless at 8 s.
- Triggers of the claimed tables fire inside the dry run and are rolled back with it (audit, versions, the marks of
  phase 1). When work exists their cost is paid twice: the dry run, then the real claim.
- Statistics are not undone: dead tuples (each rolled-back update leaves one), `n_tup_upd`, autovacuum's counters. A
  queue with a row that stands due while its sweep is gated off in TypeScript (no AI key, a provider down, DJEN off) is
  updated and rolled back at every beat: up to `limit` dead tuples a beat. Every dry run should pass `target_limit := 1`.
- **`pg_stat_statements.track = top` and `track_functions = none`** (`REVIEW/db/settings.json`). Once the questions run
  inside `work_due()`, the per-function timings this review was made from disappear into one row. Section 11 item 5
  ("each sweep's first question on Small") and "probes only where the first question is measured as costly" lose their
  instrument.
- A use of a credential must never be dry-run: `claim_court_login_check` (0268:135) reads the sealed envelope and
  writes `court_login_uses` and the audit line `court_login.opened`; a rollback would erase the record of a read that
  happened. It is a loop's claim, so the design does not dry-run it; the classification should say so.

Row locks. 42 of the 52 claims, and 14 other functions of the family, select `for update ... skip locked`.

- Claims WITHOUT it (10): `claim_billing_operation`, `claim_billing_webhook_event`, `claim_document`,
  `claim_extension_link` (keyed, a plain `for update`); `claim_conversation_turns`, `claim_flight_alerts`,
  `claim_trip_watch`, `claim_pax_document_readings`, `claim_ai_health_alerts`, `claim_deadline_lines_left` (an update
  that repeats its condition: a second caller waits, then takes nothing).
- Others WITH it: `expire_stale_ai_runs`, `expire_connections`, `expire_file_reservations`, `expire_import_batches`,
  `expire_template_imports`, `reserve_bill_reminders`, `reserve_meeting_reminders`, `end_team_accesses_due`,
  `candidate_reading_due`, `funnel_due`, `marketing_costs_due`, `content_readings_due`, `content_plan_due`,
  `content_work_due`.

A dry run of any of the 42 locks the rows it would claim until its block is rolled back (the lock dies with the
subtransaction [PostgreSQL, not run]), so the window is that one dry run's length, not the whole call. Inside the
window a real claim running elsewhere SKIPS those rows:

- `claim_wa_outbox(target_message := X)` made by `soon()` right after a person sends (`lib/whatsapp/send.ts:252-261`)
  finds X locked, gets nothing and returns. The person's message is not sent by their own request; it goes when the
  worker runs the outbox sweep in that beat. Delay: seconds to one beat. Not lost.
- Reordering: the outbox is claimed one at a time in `created_at` order (`send.ts:249-255`). A dry run with limit 1
  locks the head; a real pass at that moment takes the second message first. Two parts of one answer to one contact can
  arrive reversed.
- The same skip, harmlessly, for every targeted claim `soon()` makes (`claim_case_documents`, `claim_case_drafts`,
  `claim_case_statements`, `claim_filing_packages`, `claim_deadline_counts`, `claim_hearing_syncs`,
  `claim_publication_triage`, `claim_publication_readings`, `claim_signature_envelopes`, `claim_djen_captures`,
  `claim_template_imports`, `claim_proceeding_history_reads`): the work a person waits on falls to the worker's beat.

One claim costs MORE asked dry than run for real. `claim_case_advances` (0055:733) evaluates six `case_advance_*_due`
functions for up to `scan` (200) candidates and PARKS those with nothing due for `wait_minutes` (360). A rolled-back
dry run un-parks them, so every beat re-evaluates the same cases for as long as the answer is "nothing to claim".

## Q3. Subtransactions and the statement timeout

[PostgreSQL internals, from the documentation and source as I know them; not run here.] A backend publishes up to 64
subtransaction ids in shared memory (`PGPROC_MAX_CACHED_SUBXIDS`). Past that it is marked overflowed until its
top-level transaction ends, and every OTHER session whose snapshot saw it must look ids up in `pg_subtrans` for its
visibility checks. The people's reads pay, not the worker. It bites with long transactions, many sessions or replicas.

At this size it does not matter, and mostly it does not happen. An id is assigned only to a subtransaction that writes
(an idle dry run assigns none), and an aborted subtransaction's id leaves the cache at once, so 100 dry runs one after
another never hold more than the nesting depth. What accumulates is what COMMITS inside the call: each housekeeping
function run "for real" inside its own exception block (up to 27), and the blocks nested in them.
`approve_case_drafts_unattended` (0182:777) opens one block per candidate, up to 100; `content_plan_due` reaches
`content_ask_art`; `claim_content_art` reaches `content_art_settle` (127 latest definitions hold an EXCEPTION block).
The 64 can be crossed only if such row-by-row writers are run for real inside `work_due()`.

The statement timeout: the service key through the Data API runs under 8 s. The platform facts say `service_role` has
no timeout of its own and inherits `authenticator`'s 8 s (`platform-facts-supabase.md:148`), and the measurement
agrees: of the 339 functions called as `service_role` none has a maximum above 8,000 ms, the largest is 7,980 ms, and
36 have a maximum of 7 s or more (`REVIEW/db/rpc_calls.json`; a cancelled statement is not recorded, so the maxima pile
up just under the limit).

Does one beat's question fit? Sum of today's MEAN times of the idle questions (same file, service role):

| Beat | Sum of means |
|---|---|
| plain 5 minutes (54 questions with a measurement) | 3.78 s |
| plus the 10-minute sweeps | 4.88 s |
| :00 and :30 (5, 10, 15 and 30 minutes; 93 questions) | 7.68 s |
| :10 (5 and 10 minutes plus `content_plan_due`, mean 2,974 ms) | 7.85 s |

Those are the swapping host's means; the design expects 5 ms a question on Small (0.5 s). But a slow day is the day
this matters, and then the answer is no: one question cancelled cancels them all. `query_canceled` is not caught by
`WHEN OTHERS` in PL/pgSQL, so the design's "an error is answered as error, which means run the sweep" cannot apply to a
timeout. The whole call fails, the housekeeping it had already done for real is rolled back with it, and the design
does not say what the worker then does. Today each claim is its own transaction and a slow one undoes nothing.

Also new with one transaction: housekeeping updates done early in the call hold their row locks until the call ends (up
to 8 s, against milliseconds today), and one transaction writing many tables in a fixed order can deadlock with a
person's action that writes two of them in the other order.

## Q4. The real classes

The 52 `claim_*` functions (latest definitions, each read in full):

- **Housekeeping, 27** (the design says "about 22"):
  - before the claim, 24: `claim_case_documents` (0024:154), `claim_case_drafts` (0029:2657), `claim_case_statements`
    (0026:473), `claim_content_art` (0387:315), `claim_deadline_counts` (0354:501), `claim_djen_captures` (0028:428),
    `claim_filing_packages` (0027:360, it also deletes files), `claim_filing_submissions` (0267:96),
    `claim_flight_checks` (0030:220), `claim_hearing_removals` (0037:1249), `claim_hearing_syncs` (0037:1049),
    `claim_letterhead_paper` (0300:173), `claim_package_signatures` (0042:434, five statements),
    `claim_pax_document_readings` (0074:1268), `claim_piece_fact_checks` (0182:214, it INSERTS the queue's rows),
    `claim_piece_filings` (0189:728), `claim_proceeding_reads` (0119:80), `claim_publication_actions` (0186:139),
    `claim_publication_readings` (0040:1295, `perform settle_publication_readings()`), `claim_publication_triage`
    (0028:1012), `claim_signature_envelopes` (0254:420), `claim_template_imports` (0079:536), `claim_wa_media`
    (0019:1330), `claim_wa_outbox` (0019:1234);
  - after the claim, 2: `claim_area_script_requests` (0273:491), `claim_personality_requests` (0272:224);
  - woven into the claim, 1: `claim_case_advances` (0055:733, parks what is not due). It cannot be split without
    rewriting its loop.
- **Pure claim, 20**: `claim_access_end_notices`, `claim_access_endings`, `claim_ai_health_alerts`,
  `claim_conversation_turns`, `claim_court_login_check`, `claim_deadline_lines_left`, `claim_djen_case_reads`,
  `claim_filing_batch`, `claim_finance_categorization`, `claim_finance_receipts`, `claim_flight_alerts`,
  `claim_money_statements`, `claim_proceeding_history_reads`, `claim_site_articles`, `claim_site_diagnoses`,
  `claim_site_domains`, `claim_site_pages`, `claim_site_publishes`, `claim_term_end_notices`, `claim_trip_watch`. Five
  are the final mark with no lease (`claim_term_end_notices`, `claim_access_end_notices`, `claim_access_endings`,
  `claim_deadline_lines_left`, `claim_ai_health_alerts`): called for real by mistake, the notice is marked told and
  never sent.
- **Keyed, not a poll, 5**: `claim_billing_operation`, `claim_billing_webhook_event`, `claim_document`,
  `claim_extension_link`, `claim_newsletter_batch`. Called by a person's action, a webhook, or with a target.
- Per-firm loop among the claims: 0. The per-firm loops are two `reserve_` functions and TypeScript (Q5).

Of the 52, 4 are the three loops' (`claim_letterhead_paper`, `claim_content_art`, `claim_court_login_check`,
`claim_filing_batch`; the last is the extension's too), 5 are keyed and 43 are sweeps'. "52 embedded queues" is 52
function names.

The other families:

- `*_owed`, 30: 20 stable questions that take a limit; 2 that need a day or a week from TypeScript
  (`agenda_digests_owed`, `weekly_digests_owed`); 7 helpers about one case or person (`case_document_owed`,
  `case_links_owed`, `case_need_owed`, `case_received_owed`, `interview_owed`, `filing_lookups_owed`,
  `conversation_papers_owed`); 1 trigger function that inserts (`finance_receipt_owed`, 0152:135).
- `*_due`, 27: 8 stable questions (`djen_probe_due`, `document_reuses_due`, `file_copy_removals_due`,
  `market_days_due`, `pax_file_removals_due`, `pop_case_openings_due`, `radar_sources_due`, `wa_numbers_profile_due`);
  12 helpers about one case, lawsuit, trip or instant; **7 that write**: `candidate_reading_due` (0324:1029, a claim:
  `reading_attempts + 1`, refused at 3), `content_work_due` (0383:1072, a claim), `funnel_due` (0336:833, inserts then
  claims), `marketing_costs_due` (0378:175, inserts, proposes, claims), `content_readings_due` (0383:801, inserts then
  claims), `content_plan_due` (0383:991, the whole plan), `end_team_accesses_due` (0322:803, ends the accesses).
- `reserve_*`, 21: 1 whole round in one call (`reserve_meeting_reminders`); 2 per firm (`reserve_client_notices`,
  `reserve_bill_reminders`); 10 per item, after an `_owed` read; 8 made by a person's action (uploads, a send, a
  document).
- `expire_*`, 6: all housekeeping writers, each a sweep's first or only call.
- `settle_*`, 8: 2 sweep housekeeping (`settle_followups`, `settle_publication_readings`); 6 keyed or a person's.

A mechanical rule separates the readers: all 28 real question functions are declared `stable`, and none of the 7
writers named `_due` is.

## Q5. Per-firm loops written in TypeScript

Six list firms and call the database once per firm whether or not anything is owed:

1. `client-notices`, every 10 minutes: `notice_firms()`, then `reserve_client_notices(org)`
   (`lib/notices/work.ts:28-43`). Measured: 20,706 calls at 124.6 ms mean, 2,580 s, the costliest poll of all (11.5% of
   the 22,463 s of sweep polls).
2. `bill-reminders`, every 30: `bill_reminder_firms()`, then `reserve_bill_reminders(org)` (182.5 ms mean) and
   `bill_reminder_deciders(org)` (`lib/finance/reminders-work.ts:26-58`).
3. `site-pages`, every 5 minutes: `firm_sites`, then `sync_site_pages(org, pages)` per site
   (`lib/site/site-work.ts:200-209`).
4. `site-members`, every 15: `site_members_to_ask(org)` per site (`site-work.ts:545-556`).
5. `site-topics`, daily: `site_attendance_subjects(org)` per site (`site-work.ts:355-370`).
6. `chatwoot-upkeep`, every 15: `wa_numbers`, then one read of `chatwoot_accounts` per firm
   (`lib/chatwoot/jobs.ts:27-40`).

Two more loop per firm and person, but only over what an `_owed` function returned (`agenda-digests`,
`weekly-digests`). `usage-meter` loops inside SQL.

What "notices and the per-firm loops as set queries (1.5 days)" has to rewrite: `reserve_client_notices` is per firm by
construction (an advisory lock per firm, the firm's daily room, hours by the client's zone) over
`notice_candidates(target_org, target_case)`, which is 363 lines (0286:568-930), uses `target_org` in 13 places and has
been defined in 12 migrations; plus `reserve_bill_reminders` (147 lines) and the three site functions. At 50 firms, 50
calls at today's mean are 6.2 s every 10 minutes, which does not fit inside one 8 s call either.

## Q6. The three loops and `worker_wants()`

How each runs today:

- `clock/conversor.ts`: `IDLE_MS = 5_000` (line 16), `TROUBLE_MS = 30_000`. One `claim_letterhead_paper()` per turn;
  after a job it asks again at once, with no pause (lines 54-60). Nothing is polled while a job runs.
- `clock/artes.ts`: `IDLE_MS = 5_000` (line 27), `RENDER_MS = 90_000`. One `claim_content_art()` per turn; again at
  once after a job (lines 166-181).
- `clock/navegador.ts` and `lib/court-browser/worker.ts`: `IDLE_MS = 10_000` (line 49). A turn is
  `claim_court_login_check()`, then `claim_filing_batch(null, 'browser')` (lines 315-327). A beat mark is upserted into
  `platform_settings` every 60 s (`BEAT_MS`, line 50; `backend.ts:461-465`). Again at once after a job (line 345). One
  job at a time. While a batch runs it makes no claim. It waits for the court's code by `take_filing_batch_code` every
  2 s for at most 5 minutes (`CODE_POLL_MS`; `CODE_WAIT_MINUTES = 5`), reading the batch's status and touching its
  lease every fifth poll (lines 171-190). It waits for the lawyer's word before a first filing by reading the filing's
  state every 1.5 s for at most 30 minutes (`WORD_MOST_MS`, line 48; `court-extension/batch-run.ts:98,131-143`),
  touching the lease every 60 s.

Does one cheap read every 10 s keep every behaviour? The 30-minute wait and the code wait: yes, untouched, they are not
claims. A batch a lawyer approves and a login just given: yes, within 10 s as today. Not as written:

- "So the wait a person feels stays at 10 s" is true of the browser only. The converter and the art drawer ask every
  5 s today; 10 s doubles their wait.
- A job that arrives while another runs is taken at once today because the loop does not rest after a job. That must
  stay: after a job, claim (or ask) immediately; rest only after an idle answer.
- **The loops' claims hold work that no queued row announces.** Item 0.5 stops the claim in phase 0, with the exit
  "the loops make no claim call while nothing is queued", while the housekeeping is split out only in phase 3.
  - `claim_letterhead_paper`: a paper `converting` with its attempts spent and its claim stale is marked `failed` only
    there (0300:185-189). Unasked, the firm's screen says "converting" for ever.
  - `claim_content_art`: an art `desenhando` with its attempts spent is marked `falhou` and settled only there
    (0387:327-333); otherwise it waits for `content_plan_due`'s 48-hour lapse.
  - `claim_filing_batch`: a batch `running` whose claim is older than 15 minutes is taken again (0264:353). No write
    makes that true, only time.
  - `claim_court_login_check`: a check is tried again after an hour, up to 5 times (0268:153-155). Only time.

What `worker_wants()` must look at, exactly:

- Converter: `firm_brands` with `letterhead_paper_status = 'converting'` and `letterhead_paper_claimed_at` null or
  older than `working_minutes`, whatever the attempts. No index covers it; the table has one row per firm.
- Art drawer: `content_arts` with `state = 'pedida'`, or `state = 'desenhando'` and `claimed_at` older than
  `working_minutes`, whatever the attempts (index `content_arts_queue`, 0387:110).
- Browser: the whole candidate predicate of `claim_court_login_check` (five tables and three JSON fields of
  `connections.metadata`, the hourly retry included), or `filing_batches` with `way = 'browser'` and `status =
  'approved'`, or `status = 'running'` with `claimed_at` older than 15 minutes.

Each depends on time, so it is a query with `now()`, not a counter, and a wake by `pg_notify` could never replace the
timer for them.

## Q7. The schedule

Today: `dueAt` (`lib/jobs/schedule.ts:49-55`) matches a daily sweep on one exact minute of the day and an hourly one on
one minute of the hour. `clock/main.ts:64` computes the next beat as the next five-minute mark after NOW, so a beat that
overruns jumps the marks it covered and nothing remembers them. `clockOrder` runs daily and hourly sweeps first
(`schedule.ts:87-89`), so the 200 s budget rarely skips them. What drops them is the jumped mark, or their own failure:
a sweep that throws is logged and not retried (`lib/jobs/sweeps.ts:47-55`).

The nine-hour stall (03:18Z to 12:25Z, `host-facts.md:18`): 15 of the 17 daily sweeps have their minute inside it
(04:20, 04:30, 04:40, 04:50, 05:10, 05:20, 05:40, 05:45, 05:50, 05:55, 06:10, 07:20, 09:00, 09:20, 10:20; only `backup`
at 03:00 and `billing-term-end` at 13:15 fall outside). Which were dropped (mark jumped) and which ran and failed is
UNVERIFIABLE here: it needs the clock's log on the VPS, which this session cannot read.

Is `last_run_at` per daily and hourly sweep enough?

- For "never dropped": only if it is the time of the last SUCCESSFUL run. Written at the start, a run that times out or
  is killed is dropped for the day, which is the stall's own failure. The deploy recreates the container after a
  5-minute grace (`clock/compose.yml`, `stop_grace_period: 5m`; `receber.sh`, `up -d --force-recreate`), and the
  container has 768 MB.
- For "never twice": two beats never overlap in the clock (one process, `await beat(next)`, `main.ts:68`), and the web
  host's fallback never runs one: none of the 24 carries `whileUsed` (checked on the list). So today's only doubles
  would be `ONE_CLOCK_ONCE` beside a running clock and, later, the second worker the capacity table names. Written at
  the end, nothing stops those.
- What it brings that the design does not handle. After a stall every late sweep is due at the first healthy beat, and
  they run FIRST (rare first), before the messages, in phase 0 when there are no lanes. 15 daily sweeps at once on a
  database that has just come back is the stall's trigger again (`backup` took 254 s; `team_unused_documents`
  3,715 ms). And a sweep with an hour for a reason runs at any hour: `billing-term-end` (13:15Z, e-mails about a plan's
  end) would go out at night. `filing-waits` guards its own hours (`remindNow`); `billing-term-end` does not.
- Two sweeps are daily in disguise and are not among the 24: `agenda-digests` and `weekly-digests` run every 15 minutes
  and gate on 7 to 12 of Brasília in TypeScript. A stall that covers those five hours drops the day's or the week's
  digest. Probably wanted (a morning e-mail is not sent in the afternoon), but it is "dropped", and unsaid.

## Q8. Lanes

Order. Among the frequent sweeps there is no order to rely on today: `inTurn` rotates the list by the beat
(`schedule.ts:76-80`), so no sweep can depend on another having run before it in the same beat. Every handoff is in the
data. Sound.

One consequence of asking once at the start of a beat: work made during the beat (a capture that brings publications)
is not seen until the next beat, where today a sweep later in the rotation takes it in the same one. On the clock
`soon()` schedules nothing (`after` throws outside a request, `clock/build.mjs:28-29`), so the chain capture, triage,
reading, deadline count, notice costs one beat a link: up to 20 to 25 minutes.

Module-scope state in what the sweeps run: `lib/ai/health.ts:29` (`known`, a 30 s cache of the providers down),
`lib/courts/djen.ts:27` (the one DJEN client), `lib/courts/tracking.ts:30` (the one Projudi source),
`lib/chatwoot/mirror.ts:326` (`bots`), `lib/cases/identity.ts:14`, `lib/brand/letterhead-download.ts:8`,
`lib/jobs/while-used.ts:14`. None carries an order. What is shared is the VENDOR: five sweeps read the DJEN from one
address (`djen-capture`, `djen-history`, `djen-cases`, `djen-watch`, and `market-reading` through `MarketDjenSource`,
`lib/jurimetrics/capture.ts:5,30`), `lib/courts/djen.ts` says the API counts calls per address, and
`registry.test.ts:133` already calls it "one lane at the DJEN and at the tribunal". The design names three lanes and
assigns no sweep to any.

Claims and two lanes at once: no double claim found. Every claim either locks with `skip locked` or repeats its
condition in the update. What is not safe is what is read before the claim: the day's ceiling of paid flight reads in
`claim_trip_watch` (0172:145, `used` summed first) and the daily cap in `claim_pax_document_readings` can each be
passed by the size of one claim when two callers run together. And every sweep that reserves messages then calls
`deliverOutbox` (`client-notices`, `bill-reminders`, the per-item reservers) claims from the one outbox: two lanes
sending at once can reverse two messages to one contact. That is possible today between `soon()` and the clock; three
lanes make it likelier.

"The per-round caps become per firm" cannot be done with the claims kept as they are. Only `claim_djen_captures` and
`claim_djen_case_reads` take a firm. None of the AI queues does: `claim_case_documents`, `claim_case_statements`,
`claim_case_drafts`, `claim_piece_fact_checks`, `claim_publication_triage`, `claim_publication_readings`,
`claim_publication_actions`, `claim_template_imports`, `claim_finance_categorization`, `claim_personality_requests`,
`claim_area_script_requests`, `claim_site_pages`, `claim_site_articles`, `claim_pax_document_readings`,
`claim_conversation_turns`, `candidate_reading_due`, `content_work_due`, `content_readings_due`, `marketing_costs_due`,
`funnel_due`. Each takes the oldest rows of every firm together. A cap per firm is about 20 redefinitions, each from
its latest migration with its pgTAP, inside an item estimated at 3 days.

"A timeout per call": a sweep's `run(service, until)` takes no abort signal and `createServiceClient()` sets no fetch
timeout, so a timeout can only race the promise: the work goes on behind it while the lane starts the next. It must be
shorter than the claim's lease (120 s for a conversation turn, `stale_seconds`, 0050:86; 10 or 15 minutes elsewhere)
and must never cut a send to a vendor between the request and the record.

## Q9. The fallback and `soon()`

What still runs on the web host after "asking first": every `soon()` (58 call lines in 48 files outside tests, by
`git grep`; the design says 64), each with its own targeted claim, unchanged; and the fallback, `sweepWhileUsed`
(called from 7 places in 6 files), which would make one `work_due()` call and run the named ones of the 55 `whileUsed`
sweeps. It never runs the 14 clock-only frequent sweeps nor any daily or hourly one.

Can the fallback and the worker both act on one row? Not at the claim. After it, yes, when a work outlives its lease
and the other runner takes the row again; most `record_*` functions then refuse the stale writer by its claim number,
but what already left for a vendor has left. Unchanged by the design.

"Silent when the mark cannot be read". Today it is the opposite: `while-used.ts:31-32` reads the mark with
`maybeSingle()` and ignores the error, so an unreadable mark counts as a dead clock and the round runs: 55 sweeps per
server instance every five minutes, thrown at a database that cannot answer one row. The design's change is right for
"slow database, live clock". For "slow database, dead clock" it leaves nothing: the clock is dead, the fallback is
silent, `soon()` fails more than ever because the database is slow, and the only thing that happens is an e-mail to the
operator, at most one an hour. What people wait on (a turn that failed, a notice, the outbox's leftovers) waits for a
person to restart something.

## Q10. The hourly full round

- During the first 30 days it bounds a wrong answer about a frequent sweep to an hour, if "a full round of every sweep"
  means "one beat an hour ignores `work_due()` for the sweeps due at it". Read literally it would run the 17 daily
  sweeps 24 times a day (24 backups). The design should say which.
- It does NOT bound the housekeeping moved out of the claims. That housekeeping is run by `work_due()`. If the claim no
  longer holds it, the full round (which runs the sweeps, hence the claims) no longer does it, and neither do `soon()`'s
  targeted claims. A `work_due()` that fails every beat (a timeout, Q3) then leaves stuck rows unsettled with no net.
- After 30 days there is no net for the sweeps asked by dry run, which are the ones whose question was inferred, not
  written. What is then unbounded:
  - the second and third questions of the 22 sweeps of Q1: a signature never polled at the vendor, a client never asked
    for their account, removals from the calendar, access endings;
  - the sweeps whose work is made by a preparing call in TypeScript before the claim: `queue_site_diagnoses` (no
    diagnosis is ever queued), `prepare_djen_case_reads` (ONE never opens a case from the DJEN),
    `market_plan_captures`, `approve_case_drafts_unattended` (ONE's own approval of a piece), `settle_followups`;
  - for `prepare_djen_captures` (0028:400, calling `sync_djen_captures`, 0028:334) the bound is the 6-hour cadence of
    the captures that already exist: a new lawyer's registration is read up to 6 hours late, not lost. With no capture
    active on the platform there is no bound.
- The cost of keeping the net for good is the design's own number: about 2,500 requests a day against 360.

## Q11. Anything else

- Capacity table, ONE's browser: "the number of contexts becomes a setting; its claim is already `skip locked`".
  `skip locked` stops two contexts taking one batch. It does not stop two batches of the same lawyer in the same court
  running at once: `approve_filing_batch` (0264:237) refuses nothing when the lawyer already has a live batch there
  (no unique index on person and system either, 0264:72-81), and `claim_filing_batch` takes the oldest approved batch
  whoever it is of. Two sessions with one court login can end each other in the middle of a filing.
- The clock's and the browser's beat marks are rows of `platform_settings` (`clock/main.ts:35-36`,
  `court-browser/backend.ts:461-465`), upserted every 5 minutes and every 60 s. Section 5 lists "settings" among the
  reference tables that move the platform's revision `my_marks` answers. Unless those two keys are exempt, every open
  tab sees the reference revision move every minute.
- The shadow's test "a sweep it called idle whose real claim returned rows" has a built-in false positive: the real
  claim runs seconds to minutes after the question, and work arrives in between. On a platform in use, "no disagreement
  for 14 days" will not be met as written.
- The idle-day arithmetic of section 5 leaves out the browser's 1,440 beat upserts a day and the clock's 288.

## Smallest fixes, in the order they matter

1. **"Wrote anything" means due.** In `work_due()`, read the transaction's own tuple counters
   (`pg_stat_xact_user_tables`) around each dry run, in production and not only in shadow: a dry run that inserted,
   updated or deleted a row answers "due", whatever it returned. Then a stuck row makes its sweep run and the real
   claim settles it; no housekeeping has to move out of any claim; `claim_case_advances` needs no rewrite; `soon()`'s
   targeted claims keep their housekeeping; and the split of phase 3 (2 days) becomes optional. To settle before
   relying on it: one pgTAP on PostgreSQL 17 proving the counters include a rolled-back subtransaction's writes
   [I believe they do, from the source; not run].
2. **A sweep declares all its questions.** `ops.sweeps` holds a list per sweep, not one; a sweep is idle only when all
   are; a preparing call (`prepare_*`, `queue_*`, `market_plan_captures`, `approve_case_drafts_unattended`,
   `settle_followups`, `expire_template_imports`) is run for real, or its sweep stays "every beat". A registry test
   fails when a sweep's run reaches an `.rpc(` or `.from(` that is not in its declaration.
3. **Classify by the catalog, never by the name.** A function is "called as it is" only if `provolatile` is stable or
   immutable (PostgreSQL refuses a write in one); everything else is a dry run or a real run by class.
4. **Keep the hourly unasked round for good**, for the frequent sweeps only, and say that it never runs a daily one.
5. **`worker_wants()` asks the claim's own predicate, time included** (the four lists of Q6), from phase 0; the
   converter and the art drawer keep 5 s; after a job the loop asks at once.
6. **Give the worker's one call its own limit and a rule for failure.** `set statement_timeout` on `work_due()` itself
   (PostgREST hoists a function's setting, `platform-facts-supabase.md:150`), `target_limit := 1` in every dry run,
   the per-firm loops and the row-by-row writers kept out of it, each question's milliseconds answered by the function,
   and in the worker: a `work_due()` that fails means "run every due sweep unasked", with an alert at the third
   failure running.
7. **The schedule's memory as a claim.** Per daily and hourly sweep: `done_for` (the scheduled instant last finished
   with success) and `claimed_at` with a lease, taken by one compare-and-set update. Late sweeps run AFTER the frequent
   ones, at most two a beat, and a sweep that writes to people carries a latest hour.
8. **Lanes by vendor as well as by kind** (one lane for the five DJEN readers), a table of which sweep is in which
   lane, and the cap per firm counted as about 20 claim redefinitions or done first as a fair order inside the lane.
9. **The fallback in three states.** Mark read and fresh: silent. Mark read and stale: run. Mark unreadable: do what
   the last successful read on this server said, and run only the messages' sweeps.
10. **One live batch per lawyer and court** in `claim_filing_batch` before the browser gets a second context.

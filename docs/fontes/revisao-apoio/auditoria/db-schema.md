# ONE architecture review: database schema (tables, columns, indexes, triggers, policies)

Dimension key: `db-schema`. Read-only review of the live dump (`review/db/*.json`, 2026-12-08) and of `packages/db/migrations` (378 files on disk, 376 applied). Every count below was computed from those files; estimates are marked.

## 1. The short answer

The schema is not sloppy: tenant integrity is enforced by the database, there are almost no duplicate indexes, triggers are scoped by column. It is **heavy by construction**: every feature brought its own tables, its own job-queue columns, its own "message sent" ledger, its own settings table, one impersonation trigger per table, and everything lives in the one schema PostgREST exposes. Nothing was ever dropped (312 `create table`, 0 `drop table`, 6 `drop index`, 2 `drop trigger` in the migrations).

What the 146.8 MB database is made of (sizes as the dump reports them):

| Part | Size | Source |
|---|---|---|
| `market_decisions` (86,607 public court decisions, analytical) | 58.9 MB (heap 26.7, 8 indexes 32.2) | tables.json, indexes.json |
| The other 312 tables | 33.8 MB (heap 7.2 MB; 13.7 MB is the 892 indexes on tables under 50 rows, nearly all one or two pages) | same |
| Outside `public` tables (catalog of 1,315 relations and 2,057 functions, auth, storage, extensions) | about 54 MB, not broken down in the dump | db_size.json minus the above |

So the product's own data is about 7.2 MB of heap. The rest is one analytical table, empty pages and catalog. On a host with 426 MB that matters (a connection's catalog cache reaches 8.3 MB, PostgREST's schema cache took 77.8 s to load: host-facts.md); on a 2 GB host most of it would be invisible. The design problems that would recur at any size are in sections 3, 4, 6 and 8.

## 2. Q1: the 313 tables by domain

Classified by name and by the migration that created each (script result; every table assigned once).

| Domain | Tables | Empty | Rows | Indexes | Triggers | Columns |
|---|---|---|---|---|---|---|
| Tenancy, identity, platform | 19 | 8 | 1,779 | 53 | 27 | 184 |
| Audit, consent, privacy | 6 | 3 | 2,156 | 19 | 7 | 54 |
| ONE's billing, plans, modules | 17 | 11 | 224 | 46 | 14 | 230 |
| ONE's public site (blog, help, leads, newsletter) | 9 | 9 | 0 | 31 | 9 | 103 |
| AI layer and ONE's work | 14 | 4 | 2,747 | 30 | 20 | 137 |
| Cases and people | 13 | 3 | 663 | 60 | 39 | 253 |
| Documents, pieces, library | 15 | 4 | 391 | 64 | 39 | 274 |
| Lawsuits (proceedings, publications, deadlines, hearings) | 26 | 9 | 867 | 123 | 78 | 469 |
| Court reference data | 13 | 0 | 927 | 21 | 3 | 132 |
| Filing and signatures | 24 | 8 | 57 | 76 | 28 | 313 |
| WhatsApp, attendance, notices | 34 | 10 | 325 | 115 | 65 | 401 |
| Team, tasks, agenda, hiring | 21 | 6 | 53 | 63 | 21 | 228 |
| Marketing, funnel, content, firm site | 26 | 6 | 88 | 73 | 25 | 374 |
| Firm finance (the books) | 33 | 25 | 75 | 95 | 40 | 477 |
| Radar and jurimetry (analytical) | 7 | 0 | 92,430 | 18 | 2 | 84 |
| Passenger module (trips, agencies, flights) | 30 | 24 | 4,042 | 98 | 46 | 359 |
| Firm settings (the remaining `firm_*`) | 6 | 2 | 12 | 10 | 9 | 60 |

**Oversized for what they do today:** firm finance (33 tables, 25 empty, 75 rows: a full double-entry book, statements, receipts, payroll, budgets, series), the passenger module (30 tables, 24 empty; 4,008 of its 4,042 rows are `airports`), ONE's public CMS (9 of 9 empty), filing (24 tables for 57 rows), WhatsApp and attendance (34 tables, 6 of them the Chatwoot mirror the owner already decided to retire).

**Are the 132 empty tables dead?** No. Static check of the latest body of the 2,051 functions in the migrations: 119 of the 132 have a function that inserts into or updates them; 101 have a writer the app calls by RPC; 12 more are written straight by app code with `.from()` (blog, help, announcements, the billing attribution tables, `modules`, `subscription_modules`, `impersonation_sessions`). Only **`notice_optins`** has no writer anywhere: it was superseded by the owner's decision of 2026-11-03 (`0088_notices_by_default.sql:38` says its rows "stay on record"). The empty tables are features built ahead of use, not orphans. Tables superseded by a decision but still live: `notice_optins`, `test_chats` (the test chat left in 0220), the six `chatwoot_*` (to leave with M7).

Tables by era: 41 came with the baseline 0000 to 0015 (23 empty), 103 in 0016 to 0099, 61 in 0100 to 0199 (40 empty: the finance plan), 41 in 0200 to 0299, 67 in 0300+.

One stale artefact of the schema: the Drizzle mirror `packages/db/src/schema/schema.ts` declares 141 tables of 313 (last commit 2026-11-03), and no file outside `packages/db` imports `@flyee/db` from `apps/web/src` or `packages` (grep). It is 8,455 lines (schema.ts 5,717 + relations.ts 2,738) that describe a database that no longer exists.

## 3. Q2: the same shape repeated per feature

Column names per table were rebuilt from the migrations (4,131 columns; matches the live count on 311 of 313 tables).

### 3.1 One job queue per table: the largest structural redundancy

`claimed_at` (plain or prefixed) exists in **48 tables holding 52 embedded queues**, with **173 queue-state columns** (`*_claimed_at`, `*_claims`, `*_attempts`, `*_retry_after`, `*_error`, `work`, `work_after` ...), about 52 partial indexes to find the due rows, and **52 `claim_*` functions**. Two tables carry two queues each (`case_drafts`: `work_*` and `filing_*`; `filing_packages`: build and `signature_*`; `wa_conversations`: `one_*` and `chatwoot_*`; `wa_messages`: send and media).

Example: converting a firm's Word letterhead added six columns to `firm_brands` (`0300_letterhead_paper.sql:30-36`) and `claim_letterhead_paper` (`0300:173`), which first runs an `update` and then a `select ... for update skip locked` over `firm_brands`. That table holds **1 row**. The function was called **195,186 times** (2,833 s). `claim_court_login_check` 118,335 and `claim_filing_batch` 118,330 calls serve tables with 0 and 6 rows.

All `claim_*` RPCs together: **733,158 of the 1,542,967 requests (47.5%) and 15,865 s (22.6% of all database time)** (rpc_calls.json). The functions named `*_owed`, `*_due`, `reserve_*`, `expire_*`, `settle_*`, `prepare_*` called by the service role add 182,744 calls and 10,743 s. Half of the traffic of this database is 52 queues asking, one HTTP request each, "is there work?" and hearing no.

This is the schema's doing, not the clock's: with the queue state spread over 48 tables there is no single place to ask. With one `jobs(id, org_id, kind, subject_id, run_after, claimed_at, attempts, error, payload)` table and one partial index on `(run_after) where done_at is null`, a beat is **one** claim. The idempotence rule (claim-then-send, `skip locked`, what is due recomputed from the data) is kept: the job row is the claim, the subject row stays the truth.

Seven tables exist only as queues and disappear into it: `hearing_event_removals`, `pax_file_removals`, `file_copy_removals`, `chatwoot_deletions`, `chatwoot_retirements`, `firm_personality_requests`, `firm_area_script_requests` (the last two share 10 of 12 columns).

### 3.2 "ONE wrote to somebody about X" ledgers

The shape `id, org_id, <subject>_id, user_id|person_id, phone, status, reason, message_id, created_at` is a table of its own per feature:

| Table | Created at | Columns |
|---|---|---|
| `filing_access_asks` | `0304_filing_access_asks.sql:53` | 11 |
| `filing_lookup_asks` | `0317_extension_versions_background.sql:206` | 11 (shares 10 with the one above) |
| `filing_waits_reminders` | `0269_filing_by_hand.sql:330` | 10 |
| `filing_batch_notices` | `0284_batch_stops_told.sql:50` | 11 |
| `bill_reminders` | `0321_bill_reminders.sql:198` | 10 |
| `hearing_staff_messages` | `0188_hearing_staff_messages.sql:51` | 9 |
| `passenger_welcomes` | `0174_passenger_welcome.sql:48` | 8 |
| `trip_day_messages` | `0173_trip_day.sql:50` | 9 |
| `agenda_digests`, `weekly_digests` | 0132, 0200 | 9 each, 8 shared |
| `finance_package_sends` | 0166 | 9 |

Eleven tables, 37 indexes, 11 triggers, 11 policies, one function family each. One `outbound_notices(org_id, kind, subject_type, subject_id, recipient, occurrence, status, reason, message_id)` with `unique (org_id, kind, subject_id, recipient, occurrence)` gives the same "reserved once, sent once" guarantee. `client_notices` (16 columns, 10 indexes, 1 row) is the same idea for clients and could be the base.

### 3.3 Other families

| Family | Tables today | Could be | What it removes |
|---|---|---|---|
| Per-entity timelines (`id, org_id, <entity>_id, kind, data, actor, at`) | `case_events`, `wa_conversation_events`, `task_events`, `candidate_events`, `funnel_card_events` | 1 `entity_events(subject_type, subject_id, ...)`; `audit_events` stays apart | 4 tables, about 10 indexes |
| One-row-per-firm settings | 23 tables (`firm_brands`, `firm_operations`, `firm_payment_info`, `firm_filing_ways`, `firm_claim_defaults`, `firm_settlement_floors`, `firm_marketing_terms`, `content_settings`, `meeting_settings`, `agenda_preferences`, `closing_goals` ...) plus 36 columns on `organizations` | about 8 typed tables, one per domain | about 15 tables |
| Links by token (`token_hash, expires_at, revoked_at ...`) | `client_links`, `pax_confirm_links`, `firm_invitations`, `partner_invitations`, `extension_links` | 1 `access_links(kind, ...)` plus a narrow table where a kind needs more | 4 tables |
| A flight leg | `flight_segments` (case), `tracked_legs` (monitored trip), `pax_trip_legs` (agency): the same 7 columns in all three | 1 `flight_legs` with an owner | 2 tables |
| Imports | `import_batches`+`import_rows`, `deadline_imports`+`deadline_import_rows`, `finance_imports` | 1 batch + 1 row table with a kind | 3 tables |
| A person's answer to a question of the case | `case_interview_answers`, `free_justice_answers`, `civil_court_answers`, `case_document_answers` | 1 `case_answers` | 3 tables |

Catalog-plus-override pairs (`notice_kinds`/`firm_notice_kinds`, `autonomy_decisions`/`firm_autonomy`, `one_work_kinds`/`firm_one_work_*`) are a consistent, good pattern: keep.

## 4. Q3: reference and analytical data in the transactional database

- **`market_decisions`** (`0190_jurimetrics.sql:88`): 86,607 rows, 29 columns, heap 26.7 MB, 8 indexes 32.2 MB (the indexes outweigh the table: two unique text keys, `key` 5.5 MB and `content_key` 7.5 MB, the uuid primary key 3.6 MB, five access paths). It is **40% of the database and 64% of all index bytes**. It is public data (DJEN decisions on airlines), re-collectable, belongs to the passenger module, and nothing a user does writes to it.
  - It is copied **every day** by the logical backup: `packages/backup/src/tables.ts:19` excludes only `backup_runs`, `connection_secrets` and `test_chats`; every other table is exported as gzipped JSONL through the API. The stall of 2026-12-08 began after that sweep (254 s, host-facts.md).
  - It competes for the 224 to 287 MB of shared buffers with the 7.2 MB of live product data.
  - It is still aggregated at request time: `case_forecast` (authenticated) averages 1,666 ms over 70 calls; `refresh_case_forecasts` 1,092 calls at 219 ms; `record_market_day` 18,194 calls, 1,439 s. `radar_court_numbers` (27 rows, 0376) shows the right direction: a precomputed table the screen reads.
- `radar_population` (5,571 rows, 0.9 MB), `airports` (4,008 rows, 0.5 MB), the 13 court tables (927 rows, 0.9 MB): small, read-mostly, joined by the rules. They belong in the database. Their only cost is the daily backup of static rows and seed SQL in migrations (`0021_reference.sql`, 4,371 lines).

**Where it should live:** raw decisions in object storage (one compressed file per court and month) or a separate non-exposed `analytics` schema excluded from the backup; in the transactional database only the cubes the screens read (court, unit or judge, airline, problem, instance, month: count, won, award histogram). Estimate, not measured: tens of thousands of cube rows at most against 86,607 raw rows with 8 indexes; the forecast becomes a primary-key read.

## 5. Q4: 995 indexes

| Kind | Count | Bytes |
|---|---|---|
| Primary keys | 312 | 9.1 MB |
| Other unique (84 of them `unique (id, org_id)`, 98 partial) | 320 | 18.5 MB |
| Plain (183 partial) | 363 | 22.6 MB |

- **Duplicates are rare.** Exact duplicates: 2 (`deadline_import_rows_import_idx` equals `..._import_id_row_number_key`; `tracked_legs_trip_idx` equals `tracked_legs_trip_id_position_key`). Plain indexes that are a strict prefix of another index: 10 (`case_parties_case_idx`, `connections_org_idx`, `court_calendar_days_court_idx`, `djen_captures_stopped_idx`, `entitlement_grants_live_idx`, `firm_areas_org_idx`, `help_articles_locale_idx`, `memberships_org_idx`, `oab_registrations_user_idx`, `onboarding_state_user_idx`). Twelve to drop, nothing more by this test.
- **The count follows the table count**: 3.18 per table. 892 of the 995 sit on tables with fewer than 50 rows, 373 on empty tables; 913 are exactly 16 kB (an empty or one-page B-tree). At today's size the planner scans the heap anyway (in the one hour of counters, 283 of 995 indexes were scanned, 130 of 363 plain ones; the window is too short to call any unused).
- **The 84 `unique (id, org_id)`** exist so that 220 foreign keys can reference `(id, org_id)` (61 to `cases`, 20 to `people`, 18 to `proceedings`, 13 to `files`): a child row cannot point at another firm's parent. 1.4 MB. This is the best thing in the schema: keep.
- **Index-per-sweep on hot tables is the design risk.** `publications` has 20 indexes, 11 of them partial indexes over state flags, one per reader (`ack_owed`, `applied`, `final_read`, `outcome_due`, `review`, `shadow`, `shadow_claimed`, `deadline_watch`, `hearing_watch`, `cancelled`, `inbox`). `finance_bills` has 12 for 7 rows, `case_drafts`, `client_notices`, `deadlines` and `tasks` 10 each. Harmless at 321 rows; at a real firm's DJEN volume each publication insert maintains up to 20 B-trees. A single jobs table removes about 50 of these.
- **What the hot reads need at scale:** the `(org_id, <order or filter>)` list indexes (`cases_org_idx`, `publications_inbox_idx`, `publications_agenda_idx`, `deadlines_open_idx`, `wa_conversations_org_idx`, `finance_bills_open_idx`, `tasks_board_idx`), child-by-parent (`wa_messages_conversation_idx`, `case_documents`/`case_parties` by case, `proceedings` by case and by CNJ), `notifications_user_idx`, the natural-key uniques (`publications_org_id_hash_key`, `wa_messages_number_id_wa_message_id_key`) and the partial uniques that hold "one in course" invariants. Roughly 250 to 300 of the 363 plain indexes are single-purpose paths for a sweep or a foreign key on a table that will stay small.

## 6. Q5: 472 triggers, 178 functions

| What it does | Triggers | Notes |
|---|---|---|
| Support-visit write fence `guard_impersonation_readonly` | **231 (49%)** | statement-level, after insert/update/delete, one per table (`0009_impersonation.sql:94-126`) |
| `set_updated_at` | 46 | 96 tables have an `updated_at` column; 50 of them have no trigger for it |
| Other BEFORE row triggers (defaults, derived columns, guards) | 71 | e.g. `proceedings_comarca`, `proceedings_unit`, `approvals_guard_draft` |
| AFTER row triggers (mostly propagation to other tables) | 123 | wakes (about 25; `case_row_wakes_advance` alone on 10 tables), cascaded closes, usage events (5), Chatwoot marks (9), row versions (7) |
| AFTER statement, other | 1 | |

- **The fence** runs on every write statement of 231 tables, the clock's service-role writes included: a PL/pgSQL call, `auth.jwt()`, and an index probe of `impersonation_sessions` (0 rows; its index was probed 298 times in the hour of counters). Cheap per call, but it is half of all triggers, 231 catalog entries, and a new table without it is a hole a pgTAP test has to catch. One PostgREST `db-pre-request` hook that marks the transaction read-only when the JWT is a support session would do the same in one place, the zero-row write of the comment at `0009_impersonation.sql:112` included (the few writes a visit itself makes, such as ending it, would need their own path: not designed here).
- **Derived state by trigger chains.** `proceedings` has 20 triggers written by 16 migrations (0022 to 0370). A plain `update ... set status` fires 13 of them (5 BEFORE, 7 AFTER, the fence), and the AFTER ones write to `case_advances`, `case_drafts` (9 triggers of its own), `filing_packages`, `proceeding_tracking`, `deadlines`. `approvals` has 13 (16.5 kB of trigger source for a 13-column table), `case_documents` 11, `publications` 11, `cases` 10, `wa_conversations` 10. One of them is unscoped: `proceedings_recount_deadlines after update` (`0034_deadlines.sql:412`) fires on any column.
- **Fair credit:** nearly all are scoped with `update of <columns>` (`0039_case_advance.sql:296-300`, `0066:90`, `0179:139`), so the per-write CPU is small. The cost is elsewhere: 178 trigger functions each compiled per connection on first use (memory on a pooled, swapping host), and behaviour of one write spread over 16 files.
- **What could be generic or the writer's work:** the fence (231 to 1 hook); `set_updated_at` (keep as the one generic trigger, or drop where a single function writes the table); wakes and usage events (28 + 5) become one line in the writing function or a job enqueue; the Chatwoot marks leave with Chatwoot. Guards of invariants (`guard_consent_term_text`, `guard_module_version`, `money_releases_keep`, `memberships_not_in_a_partner`) are what triggers are for: keep.

## 7. Q6: the wide tables

Queue or work state = claim, attempts, retry, error, "owed" flags, revision counters of a background task. Stamps = `*_by`, `*_at`, `*_reason`, `*_auto` of a decision.

| Table | Columns | From N migrations | Work state | Decision stamps | The record itself |
|---|---|---|---|---|---|
| `case_drafts` | 62 | 3 | 13 (`work*` 6, `filing_*` 6, `auto_approval_owed`) | 17 | 32 |
| `cases` | 54 | 14 | 0 | 20 | 34 |
| `publications` | 54 | 8 | 8 (`ai_claimed_at`, `ai_attempts`, `ai_claims`, `ai_retry_after`, `ai_error`, `review_due`, `ack_owed` ...) | 17 | 29 |
| `content_pieces` | 49 | 1 | 6 | 12 | 31 |
| `deadlines` | 48 | 3 | 6 (`count_*`, `computed_revision`) | 12 | 30 |
| `wa_conversations` | 47 | 9 | 7 (`one_claims`, `one_claimed_at`, five `chatwoot_*`) plus 6 more Chatwoot mirror columns | 13 | about 21 |
| `hearings` | 35 | 4 | 8 (`sync_*`, `synced_*`) | 5 | 22 |
| `filing_packages` | 32 | 3 | 9 (two queues) | 5 | 18 |

Across the schema: 235 columns are queue or work state and 714 are decision stamps, of 4,131. 407 columns were added by a migration later than the table's own.

Two further readings:
- `case_drafts` is three things in one row: the piece (template, body, versions), the AI work on it, and its filing in court (`filing_status`, `filed_at`, `filed_protocol`, `receipt_file_id` ...), beside `filing_packages` and `filing_submissions`, which track filing again.
- `cases` carries **17 passenger-module columns** in the core table (`incident`, `airline_iata`, `flight_date`, `cause`, `airline_stated_cause`, `suspension_*` 5, `weather_*` 2, `family_choice*` 4, `partnership_id`), and `module` still defaults to `'direito-do-passageiro'` in its definition (0068; made nullable by `0274_area_cases.sql:169`). The owner's decision of 2026-12-05 (general management first) asks for the opposite shape: a `pax_cases` extension row keyed by the case.

Every update of a queue column rewrites the whole wide row (the body of a piece included, when not TOASTed) and fires the row's `update` triggers' column checks. With the queue in its own narrow table that write touches 100 bytes.

## 8. Q7: RLS, 319 policies on public tables (323 with the 4 on `storage.objects`)

- 313 tables have RLS on; 30 have no policy at all (backend only); **254 have exactly one policy, a `select`**. Only 24 `grant` statements give a session insert, update or delete: everything else is written through functions. That is a clean, defensible model.
- What a policy calls per row: `public.is_org_member(org_id)` in 124 policies verbatim and about 30 more combined with `is_superadmin()`, `finance_reads(org_id)` (27), `is_superadmin()` alone (33), `user_id = auth.uid()` (about 15). `is_org_member` (`0000_init.sql:153`) is `language sql stable security definer` with the row's column as its argument: it cannot be inlined, and it runs its `exists (select ... from memberships ...)` **once per candidate row**. No policy uses the `(select ...)` initplan form (0 occurrences of `(select auth.uid())`). At 30 cases it costs nothing; on a firm with 50,000 publications a list read under RLS is 50,000 function calls. Because a person belongs to one firm at a time, `org_id = (select public.current_org_id())` is equivalent, evaluated once, and lets the planner use the `org_id` index.
- **How much traffic the policies actually guard** (rpc_calls.json joined with functions.json):

| Path | Requests | Database time |
|---|---|---|
| authenticated, direct table (RLS applies) | 188,223 | 1,773 s |
| authenticated, SECURITY DEFINER function (RLS bypassed, firm checked by hand) | 123,528 | 34,490 s |
| authenticated, invoker function (`firm_pulse`, `radar_states`) | 1,293 | 528 s |
| service_role (RLS bypassed) | 1,223,297 | 33,216 s |

  By time, policies guard **2.5% of the database's work (4.8% of what signed-in people cause)**; by request count 12% of all. The real fence is the hand-written check inside each function: `is_org_member(` appears 603 times in the migrations and `not_authorized` raises 1,030 times. RLS is the backstop for the 146 tables the app reads directly (top: `profiles` 22,504, `memberships` 20,004, `product_modules` 14,691, `approvals` 13,138). That is acceptable; what is missing is a test that every definer function taking `target_org` checks it (other auditor: security).

## 9. One more schema gap: no change stamp

The screens poll `firm_pulse` (every 20 s) and `case_pulse` (every 1.5 to 2 s). `firm_pulse` (`0388_home_follows_content.sql:10`) is `md5` of `firm_today() || firm_pending() || firm_case_journey() || firm_publication_acks() || firm_team_waits() || ...`: it recomputes the whole home to learn whether the home changed (392 ms mean; `case_pulse` 372 ms over 10,269 calls, 3,823 s). The schema has no cheap "this firm's data changed" value. A `firm_stamps(org_id, topic, version bigint)` row bumped by the writing functions makes a pulse a primary-key read. No table is in a realtime publication and nothing uses `pg_notify` (grep: 0), although the Realtime server runs on the host.

## 10. What to keep as it is

- `org_id` on every firm table and the 220 composite foreign keys to `(id, org_id)`.
- RLS on all 313 tables, explicit grants, select-only policies, writes through functions; 30 backend-only tables with no policy.
- 1,176 check constraints; `text` + check instead of enums (13 types only), which is why 378 migrations never needed a type rewrite.
- 98 partial unique indexes holding invariants ("one draft in course per lawsuit and kind", "one scheduled hearing per moment").
- Triggers scoped by `update of`; audit written inside the SQL functions (598 inserts into `audit_events` in SQL against 38 `recordAudit(` calls from the app), row versions on consent and money tables.
- Configuration as data: `platform_settings`, catalogs with per-firm overrides, module versions.
- Court and airport reference data in the database.
- Index hygiene: 2 exact duplicates in 995.

## 11. Design versus host

| Only hurts because the host is tiny | Would recur at any size |
|---|---|
| 132 empty tables, 892 minimum-size indexes, catalog of 1,315 relations (memory per connection, schema-cache load) | 52 queues in 48 tables: 47.5% of requests are claims |
| 178 trigger functions compiled per connection | Raw analytical data in the OLTP database and in the daily backup |
| 231 fence triggers | Per-row `is_org_member(org_id)` in policies |
| | Pulse by recomputation (no change stamp) |
| | Index-per-sweep on `publications` (20 indexes) |
| | One exposed schema holding 2,057 functions, of which 1,036 are called by RPC from code |
| | Module columns in `cases`; filing state held in three tables |

## 12. Starting over: the schema I would draw

**Namespaces.** One schema per domain, and only one exposed to PostgREST:
`api` (the views and functions the app calls: about 1,000 functions today, far fewer if the home is one read), `core` (firms, people, memberships, settings), `cases`, `docs`, `lawsuits`, `filing`, `msg` (WhatsApp, notices), `work` (tasks, agenda, hiring), `mkt`, `fin`, `billing`, `site`, `ai`, `ref` (courts, calendars, airports), `ops` (jobs, outbound ledger, events, stamps), `pax` (the passenger module: its tables and its extension of a case, absent from every core query), `analytics` (cubes only). PostgREST then caches one schema, a module is a schema a firm either has or not, and the backup takes schemas by policy (`analytics` and `ref` out of the daily copy).

**What becomes one table.**

| New table | Replaces | Net |
|---|---|---|
| `ops.jobs` | 52 embedded queues (about 173 columns, about 50 partial indexes, 52 claim functions) and 7 queue-only tables | -7 tables |
| `ops.outbound_notices` | 11 per-feature "told" ledgers | -10 |
| `ops.entity_events` | 5 per-entity timelines | -4 |
| `ops.firm_stamps` | recomputed pulses | +1 |
| about 8 settings tables by domain | 23 one-row-per-firm tables | -15 |
| `core.access_links` | 5 token-link tables | -4 |
| `pax.flight_legs`, one import pair, `cases.answers` | 3 + 5 + 4 tables | -8 |
| `pax.cases` (extension) | 17 module columns of `cases` | +1 |
| gone by decisions already taken | 6 `chatwoot_*`, `notice_optins`, `test_chats` | -8 |
| `analytics.decision_cubes` | `market_decisions` raw rows (to object storage) | 0 |

**Estimated counts with today's full product scope kept** (estimates from the tallies above, not measurements):

| | Today | Starting over | Reasoning |
|---|---|---|---|
| Tables | 313 | about 255 to 265 | -56 merged or retired, +3 new. The count is mostly product breadth (17 domains in ten weeks), not waste: only about 18% is structural repetition. Deferring the finance book, agency area and CMS until a firm uses them would take it near 200, which is a product call, not a schema one |
| Columns | 4,132 | about 3,400 | -173 queue columns, -about 500 with the merged tables |
| Indexes | 995 | about 720 to 760 | -12 duplicates and prefixes, -about 50 queue partials, -about 170 with the merged tables, -8 of `market_decisions`; the `(id, org_id)` uniques stay |
| Index bytes | 50.2 MB | under 15 MB | 32.2 MB leave with `market_decisions` |
| Triggers | 472 | about 130 to 160 | -231 fence (one pre-request hook), -about 35 wakes and usage events (writer or job), -9 Chatwoot, `set_updated_at` kept generic, invariant guards and BEFORE derivations kept |
| Policies | 319 | about 260 | one select policy per table in the initplan form `org_id = (select current_org_id())` |
| Database size | 146.8 MB | about 60 to 80 MB (estimate) | 58.9 MB of raw decisions out; fewer relations and functions shrink the catalog by an amount not measured |

**What does not change:** firms isolated by `org_id`, composite keys and RLS; rules as code outside the database; every mutation audited in the function that makes it; append-only consent and versions; jobs claimed with `skip locked` and recomputed from data; the vault's custody tables reachable by no API role.

**Order if done on the living system** (each a migration, none a rewrite): (1) drop the 12 redundant indexes and move `market_decisions` out of the backup, then out of the database; (2) `ops.jobs` and move the queues to it one at a time, the busiest first (`firm_brands` letterhead, court login check, filing batch); (3) the pre-request fence, then drop 231 triggers; (4) `firm_stamps`; (5) policies to the initplan form; (6) the ledger and event merges; (7) a non-exposed schema for helpers and backend-only tables.

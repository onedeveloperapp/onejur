# ONE · verified audit, digest for the design phase

14 auditors read the repository and the measured facts; every finding was then re-derived by an independent skeptic. Below, each finding carries its text AFTER that check (verdict confirmed or corrected; a refuted one is marked and must not be proposed again). Full reports per dimension: `out/<key>.md`. Everything with the skeptics' notes and the evidence lines: `findings-full.json`.

Tally: 192 findings, 60 confirmed, 131 corrected, 1 refuted.


## db-schema · Database schema: tables, columns, indexes, triggers, policies

**Summary.** The schema is disciplined but heavy by construction. Of the 146.8 MB database, 58.9 MB is one analytical table (market_decisions), about 54 MB is outside public tables (catalog and Supabase's own schemas, not broken down) and the product's own data is 7.2 MB of heap. The 313 tables are mostly product breadth (17 domains); 132 are empty but only notice_optins has no writer. What would recur at any size: 52 job queues embedded in 48 tables (173 columns, 52 claim functions: 47.5% of all requests), raw decisions kept in the transactional database and copied by the daily backup, pulses that recompute the home because no change stamp exists, per-row is_org_member in policies, 231 identical support-visit triggers, and one exposed schema for everything. Indexes are clean (2 exact duplicates in 995); composite (id, org_id) keys, select-only RLS and column-scoped triggers should be kept. Starting over: schemas per domain with one exposed, one jobs table, one outbound ledger, one event table, firm stamps, cubes instead of raw decisions: about 260 tables, 740 indexes, 150 triggers.

**The auditor's from-scratch design.** Keep what works: org_id everywhere with composite (id, org_id) keys, RLS on every table with select-only policies and writes through functions, text plus check constraints, partial uniques for invariants, audit written inside the writing function, configuration as data.

Change the shape: (1) a schema per domain (core, cases, docs, lawsuits, filing, msg, work, mkt, fin, billing, site, ai, ref, ops, pax, analytics) with only an api schema exposed to PostgREST; a module is a schema and its columns never sit in core tables (pax.cases extends a case). (2) ops.jobs replaces 52 embedded queues: one claim per beat. (3) ops.outbound_notices replaces 11 "told" ledgers; ops.entity_events replaces 5 timelines; ops.firm_stamps makes a pulse a key read. (4) About 8 typed settings tables replace 23; one access_links table replaces 5. (5) Raw court decisions go to object storage; the database keeps cubes. (6) The support-visit fence is one pre-request hook, not 231 triggers; triggers stay for invariants and same-row derivations, propagation moves to the writer. (7) Policies as org_id = (select current_org_id()).

Estimates with today's product scope kept: about 255 to 265 tables (313 today; near 200 only if unused finance, agency and CMS are deferred, a product call), about 3,400 columns, 720 to 760 indexes under 15 MB (995, 50.2 MB), 130 to 160 triggers (472), about 260 policies, database about 60 to 80 MB (146.8).

**Numbers.**
- Tables / empty tables: 313 / 132
- market_decisions size: 58.9 MB of a 146.8 MB database (heap 26.7 MB, 8 indexes 32.2 MB)
- Heap of the other 312 tables: 7.2 MB
- Database bytes outside public tables: about 54 MB, not broken down
- Indexes by kind: 995: 312 primary, 320 other unique (84 on (id, org_id), 98 partial), 363 plain (183 partial)
- Redundant indexes: 2 exact duplicates, 10 plain indexes that are a prefix of another
- Indexes on tables under 50 rows / on empty tables: 892 (13.7 MB) / 373
- Composite foreign keys to (id, org_id): 220
- Embedded job queues: 52 queues in 48 tables, 173 queue-state columns, 52 claim_* functions
- Share of traffic that is claim_* calls: 733,158 of 1,542,967 requests (47.5%); 15,865 of 70,268 s (22.6%)
- Triggers by purpose: 472: 231 impersonation fence, 46 set_updated_at, 71 other before-row, 123 after-row, 1 other; 178 functions
- Triggers fired by a status update of proceedings: 13 of 20
- Policies per table: 319 on public tables: 30 tables with none, 254 with exactly one, 29 with two or more
- Traffic that passes through RLS: authenticated direct-table reads: 188,223 requests, 1,773 s (2.5% of all database time, 4.8% of authenticated time)
- Columns that are work state / decision stamps: 235 / 714 of 4,131
- Tables created versus dropped in the migrations: 312 created, 0 dropped; 6 indexes and 2 triggers dropped
- Empty tables with a writer: 119 with an SQL writer function, 12 written by app code, 1 with none (notice_optins)
- Drizzle mirror coverage: 141 of 313 tables, 8,455 lines, last regenerated 2026-11-03

**Open questions.**
- About 54 MB of the database is outside public tables (catalog, auth, storage, extensions): the dump does not break it down, so how much the catalog of 1,315 relations and 2,057 functions weighs is not verified (infrastructure or functions auditor).
- The link between the number of objects in the exposed schema and PostgREST's 77.8 s schema-cache load and the 8.3 MB catalog cache per connection is inference: not measured.
- code/functions-with-no-caller-found.json is not reliable as a dead-code list: absorb_case_cost and save_finance_budget are in it and each is named in one app file (functions auditor).
- Whether every SECURITY DEFINER function that takes a firm checks membership: RLS guards only 2.5% of database time, so this hand-written check is the real fence (security auditor).
- The bucket firm-files-copy holds the same 57 objects (16.7 MB) as firm-files in the same project (0205_file_copies.sql), and backups holds 7,045 objects for 30 runs: what they protect against and their retention (infrastructure auditor).
- The billing tables inherited from the previous product (modules, subscription_modules, purchase_attributions, signup_attribution, meta_attribution; packages/db/README.md:17 calls the shape inherited) are still written by app code: keep or cut is for the residue auditor and the owner.
- Whether the owner wants the firm finance book (25 of 33 tables empty), the agency area (24 of 30) and ONE's CMS (9 of 9) deferred until a firm uses them: a product decision, not a schema one.
- A pre-request read-only fence for support visits needs a path for the few writes a visit itself makes (ending it, its audit record): not designed here.
- The Realtime server runs on the host while no table is in a publication: whether to use it for the pulses or turn it off (polling and infrastructure auditors).
- Table and index usage counters cover one hour only, so no index was called unused from them; the judgement of which plain indexes the hot reads need is from the definitions, not from plans.

### db-schema-1 · 52 job queues embedded in 48 tables instead of one jobs table
(architecture · impact high · effort large · removal candidate: no · corrected)
52 queues live as columns of 48 tables (about 153 queue-state columns), with 52 claim_* functions and no single place to ask for work. claim_* is 733,158 of 1,542,967 requests (47.5%) and 15,865 s (22.6%). 59% of those (431,851) come from two always-on VPS workers polling three functions every 5 to 10 s (claim_letterhead_paper 195,186 on firm_brands with 1 row; claim_court_login_check and claim_filing_batch about 118,330 each); the rest is the 5-minute clock asking each queue with one HTTP request (about 13,700 calls per queue). Service-role *_owed/_due/reserve_/expire_/settle_/prepare_ add about 173,000 calls and 10,455 s. A redesign must keep rule 6 of CLAUDE.md (what is due recomputed from the data), and a single jobs table alone does not remove the workers' polling.
From scratch: One ops.jobs(kind, org_id, subject_id, run_after, claimed_at, attempts, error) with one partial index; writers enqueue, a beat makes one claim with skip locked, the subject row stays the truth. Removes about 173 columns, 50 partial indexes, 7 queue-only tables and 51 claim functions.

### db-schema-2 · Raw analytical decisions live in the transactional database and its daily backup
(cost · impact high · effort medium · removal candidate: yes · corrected)
market_decisions holds 86,607 public court decisions: 40% of the database and 64% of all index bytes (indexes 32.2 MB over a 26.7 MB heap), exported every day by the logical backup. It feeds the forecast, the radar, the theses by court unit given to the piece writer (unit_theses_for_piece), the hearing guide (hearing_guide_facts), the chat's answer to a doubt (market_forecast), market_projection and the operator's sample checks, which update rows; rows are re-read when the reading rule's version rises (0250:221). The case card's forecast (case_forecast, 70 calls at 1,666 ms) aggregates at request time; the firm's forecast and the radar already read daily caches (case_forecasts, radar_court_numbers). It is a candidate to move out of the transactional database and its backup behind aggregates, not to delete.
From scratch: Raw decisions as compressed files per court and month in object storage (or a non-exposed analytics schema out of the backup). The database keeps only cubes the screens read (court, unit or judge, airline, problem, month: counts and an award histogram), as radar_court_numbers already does.

### db-schema-3 · No change stamp in the schema: a pulse recomputes the page it watches
(performance · impact high · effort medium · removal candidate: no · corrected)
The schema has no single change stamp per firm or per case: only partial ones (cases.updated_at, case_events.at), which the pulses already use and which do not cover what the screens show. firm_pulse (0388) therefore hashes the full output of five of the home's reads (firm_today, firm_pending, firm_case_journey, firm_publication_acks, firm_team_waits) plus three aggregates, and case_pulse (0352:404) hashes the rows of 56 tables of the case in 57 subqueries, widened on purpose by 0298 after nine tables never moved the mark. Each visible open screen asks on a timer (20 s idle, 1.5 to 2 s while ONE works): case_pulse 10,269 calls at 372 ms mean (3,823 s), firm_pulse 1,243 at 392 ms. No migration adds a table to a realtime publication or uses pg_notify.
From scratch: ops.firm_stamps(org_id, topic, version bigint), bumped by the function that writes; a pulse is a primary-key read of one row, and the screen refetches only the topic that moved.

### db-schema-4 · Half of all triggers are one support-visit fence repeated on 231 tables
(architecture · impact medium · effort medium · removal candidate: yes · corrected)
guard_impersonation_readonly is attached as a statement-level trigger after insert, update or delete to 231 tables, 231 of the 472 triggers. It fires on every write statement, the clock's included, calling auth.jwt() and probing impersonation_sessions, which is empty; the per-statement cost is one small function call and one index probe and was not measured. A new table with org_id that lacks it is caught only by pgTAP 0012, which exempts 12 tables by name; a firm-data table with no org_id column is not checked at all. The support visit is a live feature and this is its write fence, so it is a candidate to replace with one mechanism that keeps the exemptions (audit_events and billing are written during a visit on purpose), not to remove.
From scratch: One db-pre-request hook (or a read-only database role for support sessions) that makes the transaction read-only when the JWT is a support visit: 231 triggers become one function, and no table can be forgotten.

### db-schema-5 · Everything sits in the one schema PostgREST exposes
(architecture · impact medium · effort large · removal candidate: no · corrected)
All 313 tables and 2,057 functions are in public, the one schema PostgREST exposes; no schema was ever created and no table dropped. 1,036 function names are called by RPC from code (the other 1,017 include the 178 trigger functions and inner helpers; 1,325 functions are not executable by a browser role) and 123 tables are reached only through functions. PostgREST's schema cache must introspect all of it (77.8 s load, inference); a Postgres connection caches only what it touches, so the 8.3 MB per connection is not explained by the schema layout.
From scratch: A schema per domain (core, cases, docs, lawsuits, filing, msg, work, mkt, fin, billing, ai, ref, ops, pax, analytics) and only an api schema exposed; a module is a schema; the backup chooses schemas.

### db-schema-6 · RLS calls a definer function per row, and guards 2.5% of the database's work
(performance · impact medium · effort small · removal candidate: no · corrected)
About 160 policies call is_org_member(org_id), a SECURITY DEFINER SQL function that cannot be inlined and runs its memberships lookup per candidate row; no policy uses the initplan form. Authenticated direct table reads are 187,265 requests / 1,583 s, 2.3% of the 70,268 s; with the two invoker functions that run under RLS (firm_pulse 488 s, radar_states 40 s) about 3%. Authenticated definer functions are 123,528 requests / 34,490 s (49%) and check the firm by hand, so policies are a backstop for direct reads.
From scratch: Policies as org_id = (select current_org_id()) (a person has one firm), evaluated once per query and able to use the org_id index; one test that every definer function taking a firm checks it.

### db-schema-7 · Eleven per-feature tables record the same thing: ONE wrote to somebody about X
(architecture · impact medium · effort medium · removal candidate: no · corrected)
Eight per-feature tables record the same thing, a WhatsApp message ONE sent or skipped about a subject (id, org_id, subject id, optional user or person, phone, status sent/skipped, reason, message_id, created_at): trip_day_messages, passenger_welcomes, hearing_staff_messages, filing_waits_reminders, filing_batch_notices, filing_access_asks, filing_lookup_asks (10 of 11 columns shared with the previous), bill_reminders. Three more (agenda_digests and weekly_digests, twins, and finance_package_sends) are a separate e-mail reservation shape. The eleven carry 32 indexes, one policy each and one trigger each, the shared impersonation fence; each unique key is its feature's idempotency key.
From scratch: One ops.outbound_notices(org_id, kind, subject_type, subject_id, recipient, occurrence, status, reason, message_id) with a unique key on kind, subject, recipient and occurrence: the same reserved-once, sent-once guarantee in one table.

### db-schema-8 · Derived state is spread over trigger chains written by many migrations
(quality · impact medium · effort large · removal candidate: no · corrected)
The hot tables carry many domain triggers that write to other tables with triggers of their own (proceedings 20, approvals 13, case_documents 11, publications 11, cases 10, wa_conversations 10; 195 domain triggers over 176 functions besides the 231 impersonation fences and 46 set_updated_at). A plain status update of proceedings fires 13 of its 20 triggers (5 before, 7 after, the fence). They are well scoped by column and compiled only in a connection that fires them, so the cost is mostly that one write's behaviour lives in 15 migration files (0022 to 0370), its functions in 17.
From scratch: Triggers only for invariants and for columns derived on the row itself; propagation (wakes, cascaded closes, usage events) done by the one function that writes the table, or as a job enqueue. About 130 to 160 triggers instead of 472.

### db-schema-9 · Wide tables mix the record, ONE's work state and module columns
(architecture · impact medium · effort large · removal candidate: no · confirmed)
case_drafts (62 columns) is a piece, the AI work on it and its filing in one row; publications, deadlines, hearings and filing_packages carry 6 to 9 queue columns each; cases carries 17 passenger-module columns in the core table and its module column still defaults to direito-do-passageiro, against the general-first decision of 2026-12-05.
From scratch: The record in its table; work state in ops.jobs; filing state in the filing tables only; a pax.cases extension row keyed by the case for the module's columns, so no core query or screen ever names them.

### db-schema-10 · 132 empty tables are features built ahead of use, not orphans
(waste · impact medium · effort medium · removal candidate: yes · corrected)
132 empty tables are live features with no data yet: 119 have a writing function (at least 117 reachable from app code), 12 are written by .from(, and only notice_optins is superseded (0088) and droppable. They carry 373 indexes (5.9 MB), 161 triggers and 133 policies. test_chats and the chatwoot_* tables are neither empty nor removable yet: test_chats is still read by sweeps and /t/[token], and the panel leaves firm by firm through 0375. Removal candidate: notice_optins only.
From scratch: A domain's tables are created when the first firm turns the feature on (a schema per module or feature pack), so the catalog matches what is used. Drop notice_optins now; test_chats and chatwoot_* with their features.

### db-schema-11 · Indexes: the count follows the table count; one sweep, one partial index is the real risk
(performance · impact low · effort small · removal candidate: yes · corrected)
995 indexes is 3.18 per table; 892 sit on tables under 50 rows. Redundant: 2 exact duplicates, 6 plain indexes that are a prefix of a unique one, and 38 of the 85 unique (id, org_id) indexes that no composite foreign key points at (the 223 composite FKs target 47 tables), about 46 in all. publications has 20 indexes, 16 partial (13 over state flags, one per reader); an insert maintains only those its row matches, the cost at volume is the flag updates that move rows between them.
From scratch: Primary key, the (id, org_id) key where a child references it, natural-key and invariant uniques, one (org_id, order) index per list; queue lookups served by the jobs table's single index. About 740 indexes.

### db-schema-12 · 23 one-row-per-firm settings tables beside 36 columns on organizations
(architecture · impact low · effort medium · removal candidate: no · corrected)
A firm's choices sit in 36 columns of organizations (12 migrations) and about two dozen small tables, of which only 16 are one row per firm (primary key org_id, about 10 of them settings: firm_brands, firm_operations, firm_payment_info, firm_filing_ways, firm_marketing_terms, content_settings and others); the rest are per firm and incident, per person or lists. Each has its own index, trigger and policy. The seq scans on firm_brands and firm_modules come from a sweep and a helper function, not from the split.
From scratch: About eight typed settings tables, one per domain (identity and office, brand, attendance, filing, finance, marketing, agenda, autonomy), read together in one call; the catalog-plus-override pattern (notice_kinds, autonomy_decisions) kept as it is.

### db-schema-13 · The Drizzle mirror describes 141 of the 313 tables and nothing imports it
(waste · impact low · effort small · removal candidate: yes · confirmed)
packages/db/src/schema holds a generated mirror of the schema that was last regenerated on 2026-11-03 and declares fewer than half of the live tables. No source file of the app or the packages imports @flyee/db, so it is 8,455 lines that describe a database that no longer exists.
From scratch: No ORM mirror: the app talks to the database through typed function calls; types are generated from the exposed api schema in CI, never committed by hand.

### db-schema-14 · Smaller same-shape families: timelines, token links, flight legs, imports, answers
(architecture · impact low · effort medium · removal candidate: no · corrected)
Five per-entity timelines share id, org_id, entity id, kind, data, actor, time; five tables hold links by token hash; three tables hold a flight leg with the same seven columns; three spreadsheet imports each have their own batch table, two of them (import_batches/import_rows, deadline_imports/deadline_import_rows) with a row table too, while finance_imports keeps counts only and marks its lines on finance_bills.import_id; four tables hold a person's answer to a question of the case.
From scratch: ops.entity_events(subject_type, subject_id, ...), core.access_links(kind, ...), pax.flight_legs with an owner, one import batch and row pair with a kind, cases.answers: about 16 fewer tables.


## db-functions · Database functions: where the logic lives

**Summary.** 2,057 functions (3.26 MB, 1,857 security definer) all live in `public`, the schema PostgREST exposes. The app names 1,172 of them, a browser calls 22, 703 are internal helpers and 178 trigger functions. The grants are disciplined and only 28 functions (1.4%) are truly dead; the inflation is structural. (1) Eight hub functions enumerate every feature in code, so every feature rewrites them (discard_file 18 times, case_pulse 13, firm_today 12): 655 redefinitions, 41% of all function text ever written was a rewrite, 249 of 378 migrations redefine an older function. (2) State is derived at every read, row by row, in SQL that twins TypeScript rules (case_standing, 29.8 kB). (3) A pulse is the hash of the reads it should spare. (4) 1,975 functions carry SET search_path, so no helper inlines. (5) 194 queue functions, one family per kind of work, took 89% of the service-role calls. (6) 644 of the 1,172 callable functions never ran in production. Starting over: about 640 functions in three schemas (api 440, worker 115, private 80), stored case state written by the one TS rule, an integer as pulse, one work queue, function bodies as repeatable files.

**The auditor's from-scratch design.** Three schemas. `api`, the only one PostgREST sees, holds what the code names: one read per screen or drawer (about 110), the commands of a person, a token page and the operator (about 320), two pulses. `worker` holds the queue (claim_work, finish_work, fail_work, work_due over one `work` table) and the results of work (about 115), called by the clock over a direct SQL connection. `private` holds about 80 helpers and ten generic trigger functions. About 640 functions against 2,057 (estimate). Kept as today: commands as one transaction with guard, write and audit; {ok, code} answers; skip-locked claims; explicit grants; settings as data. Changed: rules live once in packages/rules, and the worker stores what they decided in a `case_state` row, so lists, tiles and stock read stored rows; a pulse is `cases.rev` or `organizations.rev`, bumped by one trigger; what ONE did is a ledger row; file use is `on delete restrict`; settings are read once per statement; no copy and no text-reading rule in SQL; security definer only on entry points, helpers inlinable. Conventions: function bodies as repeatable files, one per function, so a change is a diff; a feature never edits another feature's function (CI by folder); check:db-refs in both directions fails on an orphan; a function budget per schema in harness:check; a module's functions are applied when a first firm gets the module.

**Numbers.**
- Functions live / names / source: 2,057 / 2,053 / 3.26 MB (PL/pgSQL 1,479, SQL 577, security definer 1,857)
- Functions named by the app's code (the real API): 1,172; internal 703; trigger functions in use 178
- Function names called through the browser client: 22 (7 pulses, 9 operator); 25 tables by .from()
- Exposed names called by code / needing no grant / dead: 669 of 731 called; about 21 reached only from definer bodies; 16 dead
- Taxonomy: read models 244, write commands 683, claim/queue 194, predicates/helpers 380, internal reads 113, internal writes 109, trigger 180, settings getters 52, test 35, operator 67
- Redefinitions: 2,706 definitions for 2,051 names: 655 redefinitions, 384 names redefined; 5.59 MB written for 3.27 MB alive (41% superseded); 249 of 378 migrations redefine an older function
- Functions with set search_path / SQL functions inlinable: 1,975 of 2,051 / 67 of 575
- True dead rate: 27 of 280 candidates (9.6%); 28 of 2,053 names (1.4%), 29 kB
- Callable functions that never ran: 644 of 1,172 (55%); 424 of 669 exposed (at most: statistics evicted 130 times)
- Settings getters and call sites: 52 getters, 468 call sites in 269 functions; 105 more functions read platform_settings inline; firm_pulse reaches 22 sites
- What the home's page reaches: 19 functions named, closure 119 functions (21 PL/pgSQL, 98 SQL), 178 kB of SQL, 123 of 313 tables
- Queue polling share: 940,909 of 1,058,343 service-role function calls (89%); 27,105 s of 67,741 s function time (40%)
- Triggers: 472 triggers, 178 functions, 169 single-use; guard_impersonation_readonly on 231 tables
- case_standing: 29.8 kB, 6 definitions, reaches 60 functions and 60 tables, 16 per-row helper call sites
- Functions with Portuguese sentences / regular expressions / audit insert: 115 / 322 / 422
- From-scratch size (estimate): about 640 functions (api 440, worker 115, private 80), about 1.3 MB

**Open questions.**
- PostgREST: does its schema cache on this instance describe functions the API roles cannot execute, and how often does its pool recycle connections (each new one recompiles and reloads the catalog)? Not verified; infrastructure auditor.
- RLS policies call public.is_org_member(org_id) directly (0000_init.sql:153, fan-in 296) with no initplan wrapper: per-row cost and correctness belong to the security and schema auditors.
- 231 impersonation triggers could be a read-only database role for support sessions: security auditor to judge.
- rls_auto_enable (Supabase's event-trigger function, security definer) is executable by anon and authenticated in functions.json: security auditor.
- pg_stat_statements evicted entries 130 times: the count of functions that never ran (644) is an upper bound; a week with track_functions = 'pl' would settle it and also give nested call counts.
- A folder supabase/migrations with the previous product's migrations (catalog, roadmap, delivery, meetings) still exists beside packages/db/migrations: residue auditor.
- The Drizzle mirror (packages/db, 8,505 lines) is imported by one file: whether the server should read through SQL instead of PostgREST is the request-path auditor's.
- The 119 queue polls per beat and firm_pulse rerunning the home's reads are quantified here only as design evidence: the sweeps and hot-path auditors own the fix.
- Four function names are overloaded (case_course_facts, judgment_path_options, save_closing_goal, template_import_proposal), which PostgREST resolves by argument names: migrations auditor.
- Whether the 197 functions of features with empty tables (finance, payroll, hiring, money) should be parked until a firm uses them is the owner's decision, not an engineering one.

### db-functions-1 · Eight hub functions enumerate every feature, so every feature rewrites them
(architecture · impact high · effort large · removal candidate: no · corrected)
Eight hub functions are copied whole and redefined when a feature touches them (6 to 18 definitions each, 80 in all). Five hold a hand list of tables that grows per feature (discard_file 3 to 22, case_pulse 30 to 56, one_work_acts 28 to 35 in 40 union branches, firm_setup_facts 5 to 14, firm_cases 13 to 20); case_standing (21 tables throughout) and notice_candidates grow by conditions. firm_today stopped being the hub at 0038 (one redefinition since, 0316): later home cards became separate RPCs.
From scratch: What enumerates features is data, never a function body: on delete restrict to files, a rev counter bumped by one generic trigger, a ledger row per act of ONE, tile rows. No feature edits another feature's function.

### db-functions-2 · Who holds a case is recomputed at every read, per row, in 30 kB of SQL
(performance · impact high · effort large · removal candidate: no · corrected)
case_standing (0364:1135, 29.8 kB, one SQL statement reaching about 59 functions and 54 tables) derives holder, reason and step of every open case from raw rows each time the list (twice per firm_cases call), the stock (which the home reads), the board or the weekly digest is read; the home's pulse does not reach it. Eleven SECURITY DEFINER helpers run once per case row and cannot be inlined; wait_owner (7 sites) and deadline_urgent_on can. That the cost is a design limit and not the host's is not verified: the timings come from 24 cases on a host in swap.
From scratch: One case_state row per case (holder, why, step, since, owed, rule version) written by the worker that already advances the case, from the one TS rule. Lists, tiles and stock are index reads of stored rows.

### db-functions-3 · A pulse is the hash of the reads it is meant to spare
(performance · impact high · effort medium · removal candidate: no · corrected)
firm_pulse is md5 of five of the home's reads (firm_today, firm_pending, firm_case_journey, firm_publication_acks, firm_team_waits), rerun every 20 s per visible home and every 1.5 to 4 s after an action. case_pulse casts every row of about 50 tables of the case to text, every 1.5 to 2 s only while ONE works or just after an action, 20 s when idle; filing_pulse casts rows too. The other four of the seven pulses hash count and max(updated_at) stamps and cost 56 to 120 ms. All seven are hand lists a new card must be added to.
From scratch: cases.rev and organizations.rev, bumped by one generic trigger on the tables a screen shows. A pulse is a primary-key read of one integer; two pulse functions instead of seven.

### db-functions-4 · One function family and one poll per kind of background work
(performance · impact high · effort large · removal candidate: no · corrected)
There is no shared queue primitive: each kind of work keeps its lease in its own table's columns with its own claim, record and retry functions, 144 by the named prefixes and suffixes (266 kB; 182 if matched anywhere in the name). They are about 900,000 of the service role's 1,058,343 function calls (85%) and 25,700 s of 67,741 s of all function time (38%). Roughly half of those calls come from the five-minute clock's sweeps; 431,851 come from two dedicated workers that poll every 5 s (letterhead, 195,186 calls) and every 10 s (ONE's court browser, 118,335 and 118,330).
From scratch: One work table (kind, subject, due_at, attempts, claimed_at) and four functions: claim_work(kinds, n), finish_work, fail_work, work_due(). Time-based dues still recomputed from data, answered for all kinds in one call per beat.

### db-functions-5 · All 2,057 functions sit in the exposed schema; a browser calls 22
(cost · impact medium · effort medium · removal candidate: no · confirmed)
No migration creates a schema: helpers, trigger functions and queue internals live in public beside the API, so PostgREST's schema cache describes all of them. The browser client calls 22 function names; the app names 1,172; 703 are internal and 178 are trigger functions. The grants themselves are sound: about 36 of 731 exposed names could lose theirs.
From scratch: Three schemas: api (only what the code names, the only one exposed), worker (the clock over a direct SQL connection), private (helpers, triggers). check:db-refs in both directions fails on an orphan.

### db-functions-6 · The same rule is written in SQL and in TypeScript
(risk · impact medium · effort medium · removal candidate: no · corrected)
The named decision rules are in packages/rules. Six rules are written on both sides (who holds a case, stagnation, settlement, minority, CPF, CNJ); the largest is case_standing (30 kB of SQL) against caseNow (about 1,070 lines of now.ts), held together by a database test and a test that parses the migration. Minority is written inline in 30 live SQL functions, with four treatments of a missing birth date. The 24 h window is not a divergence: the TypeScript constant is only a default, and both app callers take the window from the database with one extra RPC (wa_window_closes_at).
From scratch: A rule exists once, in packages/rules, versioned. SQL stores what it decided with the rule version and checks only its shape, as qualification already does (0147:38). One SQL validator per format, used by a check constraint.

### db-functions-7 · Helpers are written so the planner can never fold them
(performance · impact medium · effort medium · removal candidate: no · corrected)
Inlining only ever applies to the 575 SQL-language functions: 508 of them cannot inline (439 are security definer, 69 are invoker with only a set search_path), 67 can. Of the 52 pure helpers that touch no table, 38 are SQL and would become inlinable by dropping the SET; 14 are PL/pgSQL. The definer table readers (is_org_member: 296 function callers, 35 policy clauses, never wrapped in a subselect) need definer to read under RLS. The nested per-row executions in firm_today are real (0316:304-305), but their cost is unmeasured and wa_conversations holds 11 rows.
From scratch: security definer only on entry points. A helper used inside a query is plain SQL with no SET, or a view, or the expression itself. No scalar helper per row in a read.

### db-functions-8 · Function bodies live in numbered migrations: 655 rewrites and a lost branch
(quality · impact medium · effort medium · removal candidate: no · confirmed)
A change of one line in a function is a new migration that carries the whole function again, copied from whichever older migration the author found. 384 names were redefined at least once, and a redefinition from a stale copy already dropped another session's branch in production's database.
From scratch: One repeatable file per function (packages/db/functions/<domain>/<name>.sql), applied at each deploy; numbered migrations hold tables and data only. A change is a one-file diff and the latest definition needs no search.

### db-functions-9 · One page view makes a connection load 39% of the schema
(performance · impact medium · effort large · removal candidate: no · confirmed)
The 18 MB a connection holds after the home's reads follows from how broad the reads are, more than from any single function. The 19 functions the home's page names reach 119 functions and 123 of the 313 tables; PL/pgSQL then keeps one plan per statement and expression for the life of the connection.
From scratch: One read per screen over stored state touches a handful of tables. Reads are SQL, not PL/pgSQL wrapped around a guard. The clock uses its own connection, so the API pool never compiles the 194 queue functions.

### db-functions-10 · More than half of the callable API never ran in production
(waste · impact medium · effort small · removal candidate: no · corrected)
52 to 57% of the function names the code calls (539 of 1,036 literal RPCs, 707 of 1,235 quoted names) are absent from pg_stat_statements, which proves little: it evicted its rarest entries 130 times, and at least a dozen absent functions demonstrably ran (rows only they write exist: save_vacancy, record_payroll_reading, start_firm_site, post_room_message). Features whose tables are all empty are money_*, case fees, newsletter, blog, help and coupons, about 47 functions; finance, payroll and hiring hold rows and were used.
From scratch: A module's functions enter the database when the module is given to a first firm. Until then its files stay in the repository, unapplied, so nothing compiles, caches or tests them every day.

### db-functions-11 · 52 settings getters, 468 call sites
(performance · impact low · effort small · removal candidate: no · corrected)
About 52 to 55 one-row getters over platform_settings (28 named *_setting) are called at about 470 sites in about 270 functions; 50 more functions (not 105) read the table inline, 105 naming it in all. The five heaviest reads hold 12 to 24 static getter sites in their closure (case_pulse 5, firm_pending 6): sites, not executed statements, and untimed. Being security definer they are never inlined, so one in a filter may run per row. Settings as data is rule 4; the knobs CTE of 0364:1146 is the cheap form.
From scratch: One function returns the whole settings map; each statement reads it once in a knobs CTE, or the server passes the values in as arguments.

### db-functions-12 · Triggers form a second, hidden program
(architecture · impact medium · effort medium · removal candidate: no · confirmed)
178 trigger functions serve 472 triggers, 169 of them used by a single trigger: business reactions that fire inside other commands. proceedings carries 20 triggers and approvals 13. Nearly half of all triggers are one impersonation guard repeated on 231 tables, a definer lookup on every write.
From scratch: Triggers hold invariants only (rev, updated_at, row versions): about ten generic functions. A business reaction is a line of the command that causes it or a row in the work queue. A support session is a read-only role.

### db-functions-13 · Eligibility and text-reading rules that exist only in SQL
(quality · impact low · effort medium · removal candidate: no · corrected)
What keeps a lawsuit from being filed (filing_blocker, 7 definitions, latest 0368, 3 kB, and free_justice_, piece_filing_ and residence_declaration_blocker) and the deadline and hearing checks of what the AI read of a publication (0040:1548-1608) exist in SQL only, tested only by pgTAP; of the 29 reading_* functions two (reading_homologates_settlement, reading_decides_embargos) also have a tested TypeScript twin in packages/rules/src/judgment.ts, so that rule is written twice. About 380 to 395 functions hold a regular expression, not 322, but about 300 of them hold only short format checks of an input (uuid, digits, hash, control characters); about 77 hold a pattern longer than 30 characters, the text-reading rules among them. About 90 to 110 functions (my heuristic; 115 not reproduced exactly) hold Portuguese sentences for people outside the message catalog.
From scratch: The worker runs the versioned TS rule on the text and stores the outcome. SQL functions answer codes and facts; every sentence a person reads is in the message catalog.

### db-functions-14 · 28 functions have no caller at all
(waste · impact low · effort small · removal candidate: yes · corrected)
Of the 280 candidates, 132 are called from TypeScript through wrappers, about 110 from another live function and about 11 from a policy, check, aggregate or auth trigger; 27 have no caller in code (about 28 kB, 1.3% of 2053 names), three of them run once by their own migration. Dropping them takes a migration plus edits to the pgTAP files that call 25 of them. Four are not residue but operator write paths no screen is wired to yet, each the only audited way to write a table that has select policies only: publish_consent_term (the legal texts that wait on the owner, apps/web/ARCHITECTURE.md:325), admin_save_psc_provider (ends the authorizations when a PSC's address moves, CLAUDE.md's custody rule), admin_set_airline and admin_set_court_system_files; keep those or wire them. lead_followups_owed and one_lead_followup are recorded as unused in ARCHITECTURE.md:246. If the list holds rls_auto_enable, it is not from the migrations (not verified where it comes from) and should not be dropped by one.
From scratch: CI fails when a function has no caller in the code or in SQL. A one-off repair is a statement in its migration, never a function left behind.


## db-hot-paths · The costliest database calls, one by one

**Summary.** The 24 functions in scope are 443,425 of 1,542,967 requests and 37,402 s of the 70,268 s of database execution. None is slow for lack of an index or because of data: on the same host plain reads average 2 to 20 ms and small functions 7 to 15 ms, while these read models average 110 to 1,650 ms, even over empty tables (firm_hearings 266 ms with 0 hearings). Three software causes: every answer is recomputed from the base tables by wide functions (firm_today 31 counts over 24 tables, case_pulse 58 subqueries, case_standing 31 CTEs with 13 helpers that cannot be inlined); the same answer is computed 3 to 5 times per view and again on timers (the header center, every 60 s and on each navigation, is 43% of all authenticated execution; an idle home tab costs about 5.6 s of execution a minute); and four VPS loops poll empty queues (28% of all requests). Quick wins: counter-based pulses, a one-number header poll, no repeated reads on the home and the case page, cached entitlements, slower VPS polls. Starting over: a case_state row and a firm_attention table kept by the commands, marks for the pulses, a ledger for ONE's work, one read per screen. Planning versus execution inside a call was not measured.

**The auditor's from-scratch design.** A read side kept by the writes, under the same RLS. (1) case_state, a row per case: holder, why, step, step_since, the list's flags, next_change_at, rev; written by ONE's advance after each wake with the TypeScript rule (caseNow), which becomes the only implementation; the stock is a group by, the list an index range. (2) firm_attention, a row per thing that waits for a person (kind, subject, case, since, due_at, for_function, for_user), inserted and deleted in the transaction of the command that creates or settles it; the home, the eight attention reads and the header badge are one grouped query on (org_id, kind). (3) firm_marks and case_marks, counters bumped by the same writes: a pulse is a primary-key read or a Realtime subscription. (4) one_work_ledger appended when ONE acts, with a monthly rollup. (5) Entitlements as a column of the firm with valid_until. (6) One read per screen, in one transaction. Still computed on read: what is relative to now (overdue, soon, late: stored as instants, compared in the query), what depends on the viewer, search and free filters over case_state, the single case's own screen, rare reports from the ledger. Drift is watched with rev against computed_rev, as deadlines already do, and a reconciling sweep. Estimate: a home view from about 30 requests and 18 s of summed execution to 1 to 3 requests and 20 to 60 ms on this host; an idle tab from 19 requests a minute to 3 key reads or none.

**Numbers.**
- Share of all database work in the 24 scoped functions: 443,425 of 1,542,967 requests; 37,402 s of 70,268 s (53%)
- Calibration: plain reads on this host: profiles 5.8 ms (22,504 calls), product_modules 2.0 ms, cases 7.4 ms, memberships 19.9 ms; small functions my_partner 6.8 ms, claim_filing_batch 8.3 ms, notice_firms 10.6 ms
- Read models over empty or tiny tables: firm_hearings 266 ms (0 rows in hearings); my_task_attention 656 ms (5 tasks); firm_finance_attention 470 ms (7 bills); firm_outcome_attention 231 ms (4 lawsuit_facts)
- Header center's ten functions: 15,966 s = 43% of authenticated execution (36,791 s)
- case_pulse: 10,269 calls, 372 ms mean, 3,823 s; 58 subqueries over 58 tables, 41 hashing whole rows
- firm_today: 8,619 calls, 452 ms mean, 3,895 s; 31 count subqueries over 24 tables, 8 settings helpers
- case_standing shape: 29.8 kB, 31 CTEs, 21 tables, 13 non-inlinable helper functions
- Repeats in one home view: firm_today, firm_pending, firm_publication_acks, firm_team_waits x3 each; case_standing x2; client_link_reach x5
- Database execution per home view (sum of means of its 19 RPCs): about 18 s, plus about 4.4 s for the header center (estimate)
- Idle home tab: about 19 requests and 5.6 s of execution per minute (estimate)
- VPS polling loops: 434,564 requests (28.2% of all), 6,756 s (9.6%)
- org_entitlements: 18,707 calls, 112 ms mean, 2,098 s
- reserve_client_notices: 20,706 calls, 2,580 s, for 1 row in client_notices
- firm_one_work: 1,654 ms mean; 40 selects over 35 tables
- Case page loader: 21 .rpc( and 29 .from( calls in load-case.ts; firm_hearings x4, firm_deadlines x2 per view
- Pool memory after the home's reads: 10 connections x 18 MB = 180 MB beside 224 to 287 MB of shared_buffers on 426 MB

**Open questions.**
- Not measured: the split between planning, cold catalog load and execution inside each call (no EXPLAIN was possible; pg_stat_statements.track_planning is off). One day with track_planning on, plus EXPLAIN (ANALYZE, BUFFERS) of case_standing and firm_today, would settle whether rewriting the SQL-language functions is worth it.
- Not verified: how long PostgREST keeps a pooled connection on this project. It decides how often the cold-start cost of the wide functions is paid and how far per-connection memory grows.
- Unexplained: firm_cases alone (0.1 to 0.5 s) is cheaper than firm_case_stock alone (about 1 s) though both run case_standing over nearly the same 24 cases.
- For the request-path auditor: the case page fires at least 50 PostgREST requests per view and repeats them at every change of case_pulse; the home 30. Each is its own HTTPS round trip from Sao Paulo to Virginia through a pool of 10.
- For the timers auditor: readPendingCenter also calls sweepWhileUsed() on every read (apps/web/src/lib/firm/pending-actions.ts:41), so the header's minute poll can start sweeps on Vercel.
- For the home's auditor: three reads on /inicio outside my list are the costliest per call: firm_one_timeline 3,942 ms (38 calls), firm_home_numbers 2,483 ms (42), firm_content_week 1,887 ms (8).
- For the clock auditor: claim_content_art averages 420 ms per poll every 5 s (2,713 calls, 1,140 s), far above the other claim functions (8 to 15 ms).
- For the schema auditor: market_decisions is 58.9 MB of the 92.7 MB of table data (86,607 of 106,836 rows), written by record_market_day row by row with a savepoint per decision, for a module forecast.
- For the database-functions auditor: guard_impersonation_readonly is on 231 statement triggers; 1,857 of 2,057 functions are security definer with set search_path, which rules out inlining of every SQL helper.
- Owner's decision: may the pulses use Supabase Realtime on two small mark tables (the browser already asks its pulse straight to Supabase), or must they stay as polls?
- The growth figures (firm_case_stock at 20,000 cases: 4 to 6 s on a healthy host) are estimates from the shape of the SQL, not measurements.

### db-hot-paths-1 · The header's pending center is the largest reader of the database
(performance · impact high · effort small · removal candidate: no · corrected)
The header center is very likely the largest single reader among the logged-in screens (inferred from call counts, not measured). It reads on every change of pathname, every 60 s while the tab is visible, on every return to the tab and on each opening of its drawer. Each read is a server action that rebuilds the member context (auth.getUser, memberships, profiles, product_modules, org_entitlements) and fires 12 parallel reads, 10 of them read-model RPCs. Those ten functions total 15,965 s, 43% of authenticated execution (23% of all 70,268 s; the clock's service role is 33,216 s), across ALL their callers: /inicio calls all ten as well, and /financeiro, /settings/team and the home summary action one each. The center's own share is not measured; home-only calls (firm_pulse 1,243 including its polls, read first by every home load since 2026-11-05; firm_case_stock 357) against 4,100 to 8,600 calls of the seven older functions put it at roughly 70 to 90% of the calls. On /inicio the ten repeat what the page read a moment before.
From scratch: The badge reads one grouped query over a firm_attention table (or its counter row), and the groups only when the number changed or the panel opens. No read on navigation.

### db-hot-paths-2 · The pulses recompute what they exist to avoid reading
(performance · impact high · effort medium · removal candidate: no · confirmed)
case_pulse hashes 58 subqueries over 58 tables, 41 of them the full text of every row of the case, and averages 372 ms; the code's comment assumes about 10 ms. firm_pulse runs five whole read models (firm_today, firm_pending, firm_case_journey, firm_publication_acks, firm_team_waits) and keeps only an md5. They are polled every 1.5 to 20 s per open screen.
From scratch: case_marks(case_id, rev) and firm_marks(org_id, rev) bumped by the writes. A pulse is one primary-key read, or a Realtime subscription with no request at all.

### db-hot-paths-3 · One home view computes the same read models three to five times
(waste · impact high · effort small · removal candidate: no · corrected)
A view of /inicio runs firm_pulse alone first, then 29 parallel entries (at most 28 reads: one is cookies(), two are for a manager only), then the header center. firm_today, firm_pending, firm_publication_acks and firm_team_waits are each computed 3 times (and once more at every 20 s poll of firm_pulse while the home stays open), case_standing twice (firm_case_stock for the whole firm, firm_cases for the page's cases) and client_link_reach five times. The 20 RPCs of one view (firm_setup_facts included) sum to about 18.4 s of database execution by their means in rpc_calls.json, plus 4.3 s for the center's ten (4.4 s with org_entitlements). Those means were taken under contention on a host in swap and exclude calls cancelled at 8 s; 8.3 s of the sum comes from three functions with few calls (firm_one_timeline 38, firm_home_numbers 42, firm_content_week 8). host-facts.md gives 0.1 to 1 s per read when run alone, and 6 to 36 s for the home's reads fired together.
From scratch: One read per screen: a single function or SQL batch returns marks, attention, stock and the latest cases in one transaction, so no sub-result is computed twice.

### db-hot-paths-4 · Every answer is computed on read by wide functions; the cost is per call, not per row
(architecture · impact high · effort large · removal candidate: no · corrected)
None of the hot read models reads a stored answer (no materialized view, no summary table, no app-side cache). On this host authenticated table reads average 2 to 20 ms (8.5 ms weighted over 187,265 calls; case_documents at 60 ms is the outlier) and small functions 7 to 15 ms, while the read-model functions average 65 to 3,940 ms (280 ms weighted over 125,779 authenticated function calls), as slow over empty tables as over full ones (firm_hearings 266 ms with no hearing). With tables of 0 to 50 rows, data volume and missing indexes cannot explain it: the cost is per call. That it is the functions' own width (dozens of subqueries, nested helpers, plans, catalog) is an inference: planning versus execution was not measured and track_functions is off. The means also carry contention, since these functions are fired 12 to 30 at once over a pool of 10 connections on a host in swap (host-facts.md: 0.1 to 1 s each when run alone, most 80 to 300 ms, which is still 10 to 100 times a table read).
From scratch: Maintained read side: case_state per case and firm_attention per waiting item, written by the commands; reads are indexed queries. Only what is relative to now or to the viewer is computed on read.

### db-hot-paths-5 · An idle tab is a steady load on the database
(cost · impact high · effort small · removal candidate: no · corrected)
A home left open and visible (a hidden tab asks nothing: use-live-read.ts:141, pending-center.tsx:117) asks firm_pulse 3 times a minute (each runs 5 read models) and the header center once: about 20 PostgREST requests plus the bell's 1, 25 read models, 5.6 s of execution a minute by the means measured on the swapping host (9% of a core). Any other dashboard page: about 17 requests plus the bell's, 4.4 s. A case screen while ONE works asks case_pulse every 2 s plus the answer's time, so 23 to 30 a minute: 9 to 11 s.
From scratch: An idle tab holds a Realtime subscription to its mark row, or reads one row every 20 s. Nothing is recomputed until a write bumps the mark.

### db-hot-paths-6 · The wide read functions leave 18 MB per pooled connection on a 426 MB host
(cost · impact high · effort large · removal candidate: no · corrected)
One connection holds 18 MB after the home's reads once (8.3 MB catalog cache, 148 plans, 17 compiled functions), against 1.5 MB fresh. If all ten pooled connections reach that state it is up to 180 MB (a ceiling, not measured; pool retention not verified) on a 426 MB host whose shared_buffers of 224 MB can fill with at most the 147 MB database. The cause is the breadth of what the home's reads touch (tables, every index of each, the statements of 17 PL/pgSQL functions), not data and not the catalog's total of 2,057 functions.
From scratch: Reads are short indexed queries over two or three read tables: a connection keeps a handful of plans (about 2 MB, estimate), so a small host is not overcommitted by its own pool.

### db-hot-paths-7 · The rule of who has a case exists twice; its SQL twin is the costliest object
(architecture · impact high · effort large · removal candidate: no · corrected)
case_standing (29.8 kB, the longest of 2,057 functions) repeats in SQL the rule the case screen computes in TypeScript (now.ts), kept equal by tests. One statement of 31 CTEs over 21 tables with 13 helpers called per case, package or deadline (some conditionally), language sql with security definer, so planned on every call on PostgreSQL 17 (not measured). firm_case_stock, little more than it, has the second-highest mean (1,222 ms; about 1 s for 24 cases), yet with firm_cases it is only 1.3% of all execution: costly per call, not in total.
From scratch: The TypeScript rule is the only one: ONE's advance, which already visits a case after every change, stores holder, why, step and step_since in case_state. The SQL twin goes or stays as a nightly reconciler.

### db-hot-paths-8 · Four VPS loops poll empty queues: 28% of all requests
(waste · impact medium · effort small · removal candidate: no · corrected)
Three VPS services (the converter, the art renderer, ONE's browser) poll four claim functions every 5 or 10 s around the clock for queues that are almost always empty: 434,564 of 1,542,967 requests (28%) and 6,756 s (9.6% of execution). 1,140 s of that is claim_content_art, live for about 11 hours that overlap the stall of 2026-12-08, so its 420 ms mean is not a steady cost; the three older functions are 431,851 calls and 5,616 s (8.0%), at 8 to 15 ms each.
From scratch: Workers sleep until told: the write that enqueues wakes them (a notify or a flag the five-minute beat carries), with a slow safety poll of one combined question.

### db-hot-paths-9 · firm_cases computes the whole firm before cutting a page
(performance · impact medium · effort medium · removal candidate: no · corrected)
firm_cases builds 10 firm-wide aggregates, flags every case in the list's scope (closed ones included; the whole firm when no filter narrows it), counts 25 filters and 10 numbers over them, and only then takes the page and calls case_standing for it (and for the whole firm first when the view is a holder or step). The home asks it for 5 rows and one count, the controladoria for 1 row. Its work grows with every case the firm ever had, on each page, sort and debounced search (300 to 400 ms); today's 709 ms mean, with at most 24 cases in a firm, is fixed cost (two very large statements planned per call on a swapping host), so the growth is a forecast, not what was measured.
From scratch: The flags live on case_state; a page is an index range on (org_id, updated_at), the filter counts a separate group by asked once, not with every page.

### db-hot-paths-10 · The case page asks the same functions several times per view
(waste · impact medium · effort small · removal candidate: no · corrected)
One view of a case calls firm_hearings four times (one per list, each recomputing the same five counts), firm_deadlines twice and firm_team five times (load-case.ts:316 and :496, plus the team names read inside caseDeadlines, caseHearings and loadCasePublications, none memoized), among at least 21 RPCs and 29 table reads written in load-case.ts alone, before its sub-loaders; every change of case_pulse refreshes the route and reads all of it again. firm_hearings cost 1,398 s in the window (5,265 calls, 266 ms mean) with no hearing in the database today (whether rows existed earlier in the window is not verified).
From scratch: A case's hearings and deadlines are plain reads by case_id inside the one read of the case screen; the team is read once per request.

### db-hot-paths-11 · org_entitlements is recomputed on every server request
(waste · impact medium · effort small · removal candidate: no · confirmed)
getMemberContext calls org_entitlements on every page render and server action (the header center's included), though the answer changes only when a subscription, a grant or a provisional PIX window changes: 18,707 calls and 2,098 s in the window.
From scratch: Entitlements are a jsonb column of the firm with valid_until, rewritten at billing events and read with the membership row.

### db-hot-paths-12 · ONE's work report is rebuilt from 35 tables on each view
(performance · impact medium · effort medium · removal candidate: no · corrected)
firm_one_work reads one_work_acts, a union of 40 selects over 35 tables, each bounded by the period asked: the home asks the current month for one line of text, /trabalho-do-one twelve months, the function allows 24. Mean 1,654 ms over 226 calls. With a few hundred rows per table that is the fixed cost of 40 selects planned on each call, not data volume; as data grows, the selects on tables with no (org_id, time) index (wa_messages, case_documents, funnel_card_events among them) will grow with the whole history, the indexed ones with the period. The home pays for one_work_acts twice per view: firm_one_timeline (3,942 ms mean) reads it too; firm_home_numbers is 2,483 ms.
From scratch: An append-only one_work_ledger written where ONE acts (beside the audit event) with a monthly rollup; the report, the timeline and the home's numbers read it.

### db-hot-paths-13 · The notices sweep recomputes every firm's candidates each beat for almost nothing
(waste · impact medium · effort medium · removal candidate: no · corrected)
Every ten minutes (apps/web/src/lib/notices/jobs.ts, `every: 10`; also while ONE is used, and right after nine kinds of write through settleNotices/settleFirmNotices) reserve_client_notices is called once per firm that has a notice kind on (notice_firms: under three firms per round on average, 20,706 / 7,315). Each call takes an advisory lock and, while the firm's 24-hour room is not spent, runs notice_candidates (21.4 kB, the third longest function) over the whole firm. 20,706 calls and 2,580 s; client_notices holds 1 row today (rows leave with a cleared firm, case or message, so how many were ever produced is not known). The work is firms with a kind on times rounds, whatever is due.
From scratch: Still recomputed from the data, but as one set query over all firms keyed by indexed instants (hearing start, filing day), so a beat with nothing due costs one index probe.

### db-hot-paths-14 · Helpers are called per number and per row, and cannot be inlined
(quality · impact low · effort small · removal candidate: no · corrected)
Settings are read through one stable security-definer SQL function per number (7 in firm_today, 5 in firm_pending, 7 plus firm_autonomy_mode in case_standing, 4 in firm_hearings), once per call, and row helpers of the same kind run per case, package or deadline (filing_package_hold per package, deadline_review_reasons_of per deadline); none can be inlined (security definer and set search_path). deadline_review_reasons_of reads its setting only for a deadline whose count failed, not for every row. firm_filing_attention runs filing_packages_waiting twice (list and total). deadline_urgent_on and wait_owner are plain immutable SQL. The gain is not measured: with 43 deadlines, 30 cases and 3 packages no percentage is supported, and case_standing itself, a 29.8 kB LANGUAGE sql function planned again at every call on Postgres 17, is a likelier cost than the setting helpers (also not measured).
From scratch: Settings arrive once as one jsonb value; row rules are immutable expressions or stored columns; a list and its total come from one materialized set.


## request-fanout · Server-side request path: round trips per screen

**Summary.** Every logged request pays 7 round trips (RT) in 5-6 sequential hops before the page reads anything: getUser in the middleware, getUser again in the context, 3 reads, org_entitlements alone, firm_finance_access. Then the screens fan out: /inicio 36-40 RT, /casos/[id] about 107-127 RT in 13-15 hops (2 s of pure network at 150 ms), /c/[token] 19. The header's pending center adds 20 RT per navigation and per minute per tab through a server action and accounts for 43% of the authenticated database time. Nothing is cached across requests; only getMemberContext is memoized per request. router.refresh and every revalidating action re-run layout and page whole. The middleware's auth call has no deadline (504s) and an auth failure redirects a signed-in person to sign-in. Page reads use the session client under RLS (keep). The newest screens (/tarefas, /pessoas, /numeros, Retomadas) already read 1-3 functions that return the screen: that is the target. From scratch: local JWT check (0 RT), one viewer function, one read-model function per screen, a stamp for the header, cached reference data: 2-3 RT per page.

**The auditor's from-scratch design.** Per request only the session check stays, and it is local: verify the access token in the middleware (asymmetric keys, JWKS in memory), read aal from its claims, refresh on expiry with a 2 s deadline, never redirect to sign-in because auth did not answer; skip prefetches. 0 round trips.
One viewer function, my_viewer(), no argument (one firm per person): membership, firm, modules, profile, finance level, second factor owed. The shell's client components take it from ViewerProvider; entitlements leave the context.
One read model per screen as a stable SQL function returning JSON with the screen's stamp from the same snapshot (screen_home, screen_case, screen_inbox, screen_finance, client_link_view), composed from today's tested functions, checking the firm once. Viewer and screen go out together: one hop. A slow part is a second function under Suspense, so no card takes the page down. Keep PostgREST RPC and the session client under RLS.
The header reads a stamp from the browser and the list (my_attention) only on change; never a server action for a read.
Cache across requests only reference data (modules, settings, courts, court systems, airlines, PSCs, piece kinds) for 10-60 min with a tag the operator's write clears; staleTimes 30 s on the client router.
A write returns the new stamp and its card; the client re-reads one card.
Budget, held by a call-count test per loader: page 2-3 round trips, navigation 1-2, action 2, token page 1. Home 36-40 becomes 2; a case about 110 becomes 2-3; floor of a case about 2.1 s becomes 150-300 ms from Virginia, under 10 ms in São Paulo.

**Numbers.**
- Fixed round trips per full page load before the page's own reads: 7 (8 with no second factor), in 5-6 sequential hops: 750-900 ms at 150 ms per hop
- /inicio round trips, full load (manager): 36-40 server-side (29-33 own), 6-7 hops; about 67 with the header poll (20) and the browser chrome (11)
- /casos/[id] round trips, full load: about 107-127 (100-120 own), 13-15 hops, floor about 1.95-2.25 s at 150 ms, 26-30 ms in-region
- Pending center cost per poll: 20-24 round trips (1 auth + 5 context + 14-18 reads), about 2.9 s of database time by the recorded means; every navigation and every 60 s per visible tab
- Share of authenticated database time spent in the ten attention functions the header polls: 15,965 s of 36,791 s = 43.4%
- firm_today calls versus home views: 8,619 calls versus at most 903 home views (firm_setup_facts calls): at least 89% from the header
- Member context reads: org_entitlements 18,707 calls (112 ms mean, 2,098 s); memberships 20,004; profiles 22,504; product_modules 14,691; firm_finance_access 2,695; together 2,937 s = 8.0% of authenticated time
- Server files that read context.entitlements: 1 (settings/team/load-team.ts:318)
- Duplicate reads in one case view: firm_team x5, firm_hearings x4, platform_settings x4, cases x2-4, case_parties x3, firm_deadlines x2, courts x2, court_systems x2
- Database time of 16 calls of one case view: about 5.6 s (case_notices 1,039 ms, case_document_needs 689, firm_hearings 4x266, firm_deadlines 2x375, firm_team 5x174, case_free_justice 439, case_links_owed 337, case_pulse 372)
- Session checks over the network per request: 2 (middleware and context); 0 uses of getClaims; 37 auth.getUser() call sites in apps/web/src
- Cross-request caches in the app: 0 for the logged area (no unstable_cache, revalidateTag, 'use cache' or staleTimes); React cache on 2 functions
- Refresh and revalidation sites: router.refresh() 156 in 84 files; revalidatePath 206 (11 on "layout")
- /c/[token] round trips: 19 in 5 hops; the token resolved 15 times; anon statement timeout 3 s
- Screens that already read 1-3 functions: /tarefas 1-2, /pessoas 2, /numeros 3, /marketing/retomadas 1, /trabalho-do-one 1, /marketing/resultados 2, /marketing/radar 2
- Round-trip budget from scratch: middleware 0; full page 2 (3 where a slow part streams); soft navigation 1-2; server action 1 write + 1 card; header 1 stamp from the browser; /c/[token] 1

**Open questions.**
- Not verified: whether a server action and the re-render its revalidatePath triggers share React's cache() scope in Next 15.5 (if not, each such action resolves the member context twice).
- Not measured: how many Link prefetch requests a screen fires in production (112 files outside the menu use next/link with the default prefetch); each one is a middleware auth round trip.
- Not verified: whether the Supabase project signs tokens with asymmetric keys already; local verification with getClaims needs them (or an HS256 check with the JWT secret on the server).
- For the database-functions auditor: firm_today, firm_pending and the attention functions take 130-680 ms each for 30 cases, and firm_one_timeline 3.9 s, firm_home_numbers 2.5 s; a composed screen function inherits these costs under the 8 s limit unless they are made cheaper first.
- For the polling auditor: firm_pulse and case_pulse are also the first sequential hop of five page loaders; the stamp's cost decides how cheap the header and the live screens can be.
- For the residue auditor: announcement_banner reads two empty tables on every full load; hooks/use-current-org.ts still carries the previous product's comment ('professional's workspace', 'multi-clinic'); the general /casos list reads the passenger module's airlines table for every firm (load-cases.ts:62), which also touches the owner's 'module only when chosen' decision.
- For the security auditor: an auth-server failure in the middleware is treated as 'no user' and redirects to sign-in (middleware.ts:284-288); the redirect is safe but indistinguishable from a logout.
- Owner's decision if the redesign goes ahead: whether an 8 s statement limit per screen function is acceptable for the case screen, or the screen is split into two or three streamed parts from the start.

### request-fanout-1 · The header's pending center polls 14 heavy reads through a server action on every navigation and every minute
(performance · impact high · effort medium · removal candidate: no · corrected)
PendingCenter calls the server action readPendingCenter on each pathname change, every 60 s while visible, on tab return and on opening the drawer. Each call is 1 middleware auth RT + 5 context RT + 13-17 reads (10 attention RPCs, approvals x2, psc_providers, 0-4 subject reads). /inicio reads the same 12 things while its page streams. At least 89% of firm_today's 8,619 calls come from the header; the ten functions sum 15,965 s (43.4% of authenticated time, other callers included); their means sum to about 4.3 s of database time per poll, not 2.9 s. Server actions run one at a time in Next 15.5, so a write made by server action waits behind a poll in flight.
From scratch: One my_attention() function returning badge and groups. The browser asks the firm's stamp straight to Supabase and fetches the list only when the stamp moved or the panel opens; the home hands its own answer to the header. Never a server action for a read.

### request-fanout-2 · One view of a case is about 100-120 database round trips in 13-15 sequential hops
(performance · impact high · effort large · removal candidate: no · corrected)
One view of a case is about 100-120 database round trips (floor about 104 for an empty case) in 10-15 sequential hops: case_pulse, cases, a wave of about 57 reads, a wave of about 40, then one more; helpers chain 2-4 waves inside each wave and do N+1 per open (proposed) draft (case_draft_versions, case_draft_sources), per ready package (filing_package_sheet), per lawsuit (movements) and per package held for an unconfirmed class (case_type_filing_of). At 150 ms per hop the floor is 1.5-2 s. The peak fan-out is about 50 concurrent requests, five times PostgREST's pool of 10; the total is ten times.
From scratch: screen_case(id): one stable function that checks the firm once and returns the whole screen as JSON with its stamp from the same snapshot, composed in SQL from today's functions; a slow part (notices, pieces) as a second function streamed under Suspense. Budget 2-3 round trips.

### request-fanout-3 · The same read repeated inside one case view: firm_team x5, firm_hearings x4, platform_settings x4, case_parties x3
(waste · impact high · effort small · removal candidate: yes · corrected)
Within a single render of /casos/[id] helpers fetch what a sibling already fetched: firm_team five times, firm_hearings four (one per tab filter, mergeable into one call), firm_deadlines twice, platform_settings five times by key, the case row 2-4 times, case_parties three (different columns), courts, court_systems, flight_segments and psc_providers twice, firm_finance_access twice (layout and loader). Only three helpers receive what the loader has (loadCasePieces and pendingApprovalsOf the team's names, loadFlightChecks the segments); the rest read again. All are stable reads, so sharing them is safe.
From scratch: A loader reads each fact once and passes it down; helpers take data, not a client. Inside one screen function the team, the case row and the settings are read once by construction.

### request-fanout-4 · The home fires 29-33 reads (36-40 with the fixed path) and fails whole when one of them fails
(performance · impact high · effort medium · removal candidate: no · corrected)
loadHome awaits firm_pulse alone, then 28 reads in one Promise.all for a manager (26 otherwise), plus up to 4 more for decisions: 29-33, or 36-40 with middleware, context and layout. Each call re-checks membership and takes its own pooled connection (10 exist). When firm_today errors the page returns the error state though the others answered. firm_modules (twice) and profiles are read again beside the context's own reads of them; onboarding_state is read twice in the wave by two keys (the context does not read it). The means of firm_one_timeline, firm_home_numbers and firm_content_week rest on 38, 42 and 8 calls.
From scratch: screen_home(period) for what is above the fold (attention, today, setup) with the stamp in the same snapshot; the numbers and the timeline as a second function under Suspense. A part that fails says so in its card; the page never depends on one read.

### request-fanout-5 · The session is verified over the network twice per request, with no deadline; an auth failure looks like a logout
(risk · impact high · effort small · removal candidate: no · confirmed)
The middleware calls auth.getUser() (a GET to the auth server in Virginia) on every matched request, and getMemberContext calls it again. Neither has a timeout, so a stalled auth server hangs the middleware until Vercel answers 504 MIDDLEWARE_INVOCATION_TIMEOUT. When the call fails, auth-js returns user null and the middleware redirects the signed-in person to /auth/sign-in. Local verification (getClaims) is used nowhere.
From scratch: Verify the access token's signature locally in the middleware (asymmetric keys, JWKS cached), read aal from the same claims, refresh only on expiry with a 2 s deadline, and keep the page with a notice when auth does not answer. 0 round trips per request.

### request-fanout-6 · The member context costs 5 round trips in 3 hops per request and nothing of it is cached across requests
(performance · impact high · effort medium · removal candidate: no · confirmed)
getMemberContext runs getUser, then memberships + profiles + product_modules in parallel, then org_entitlements alone. It is memoized per request only (React cache); every page view, every server action and every header poll resolves it again. The layout then adds firm_finance_access (and second_factor_required for an account with no factor) before the shell's first byte: 5-6 sequential hops, 750-900 ms of network.
From scratch: my_viewer(): one function, no argument (one firm per person), returning membership, firm, modules, profile, finance level and whether a second factor is owed. Sent in parallel with the screen's function, so the page is one hop.

### request-fanout-7 · org_entitlements is awaited alone on every request and its result is used by one server file
(waste · impact medium · effort small · removal candidate: yes · corrected)
org_entitlements is awaited alone as the third hop of the member context (fourth counting the middleware) for every request of a person in a firm, and context.entitlements is read by one server file (settings/team/load-team.ts:318). The 18,707 calls (112 ms mean, 2,098 s) include the browser's plan chip and the billing screen. What can go is the per-request await, not the function: SQL gates (0003, 0012, 0204, 0256), billing-notices and the billing screen call it. Its inputs change on billing events, an operator's suspension, and at time boundaries (a grant's expiry, the grace and provisional windows), so a cached answer needs an expiry.
From scratch: Entitlements are not part of the request context: a limit is read where it is enforced (the database function that adds a seat already can), and the plan's name for the menu comes with my_viewer().

### request-fanout-8 · router.refresh() and every revalidating server action re-run the layout and the whole page
(performance · impact high · effort large · removal candidate: no · corrected)
A server action that calls revalidatePath costs the middleware auth call, the context (5), its write, then a re-render of layout and page from the root in the same response (the case page: 50 reads written in load-case.ts plus its helpers', about 100, an estimate). router.refresh() (156 uses in 84 files) re-renders from the root: 7 fixed reads plus the page. A soft navigation skips the layout but pays middleware + context + page, and the header's pending center fires a server action of about 18-20 reads on every pathname change. A link back to a visited page reads again (staleTimes.dynamic is 0 by default); the browser's back/forward restores the page from the router cache with no request, though the header's action still runs. recordAudit adds a third server getUser plus an insert at only 18 server call sites (operator console, billing, impersonation, two WhatsApp actions), not on ordinary case actions.
From scratch: A write returns the new stamp and the card it changed; the client re-reads that card with one function. revalidatePath only for another route that really changed; staleTimes.dynamic 30 s with the stamp correcting a stale screen.

### request-fanout-9 · The shell re-reads from the browser what the server layout already holds
(waste · impact medium · effort small · removal candidate: yes · corrected)
On each full load the shell's client components make four GET /auth/v1/user and eight REST calls from the browser: profiles (user chip); memberships, profiles and org_entitlements (plan chip); announcements and announcement_dismissals, both empty (banner); notifications, again every 60 s while the tab is visible and up to every 3 s on a screen-changed signal (bell); platform_settings 'support' (widget). Only four of the eight repeat what the server already read in the same request through getMemberContext (display name, email, org id, timezone, entitlements; not avatar_url), and none of it is in the viewer prop the layout passes to the shell, so removing them means widening that prop. The banner, the bell and the support channels are not read by the layout at all: they can move to the server read or drop their getUser, but they are not duplicates.
From scratch: The shell takes name, e-mail, firm, plan and the open announcements from the viewer the layout already read (ViewerProvider); only the bell's unread count follows the stamp.

### request-fanout-10 · Reference data is fetched from Virginia on every view; no cross-request cache exists
(performance · impact medium · effort small · removal candidate: no · confirmed)
Small tables that change only when the operator edits them are read per request: product_modules (3 rows) in every context, platform_settings from 42 call sites, psc_providers, courts, court_systems, airlines (also by the general /casos list), piece_kinds, deadline_acts, law_areas. Each is 2-7 ms in the database but a full round trip and a pooled connection.
From scratch: A reference module on the server with a 10-60 minute in-process cache per table and a tag the operator's write invalidates; per-firm data is never cached, the stamp says when to read again.

### request-fanout-11 · The passenger's page by token is 19 round trips, and resolves the same token 15 times
(performance · impact medium · effort medium · removal candidate: no · corrected)
The render of /c/[token] is 16 round trips, 18 when the firm has a logo: client_link_open, then 14 client_link_* in parallel, then client_link_brand, and only with a logo a service-role read of files and a storage signed URL. That is 3 sequential hops, 5 with a logo (about 750 ms floor at 150 ms each, an estimate). The token is resolved 16 times in the render (each function calls client_link_by_token) and 2 to 4 more times by server actions the page fires on mount (receipts, marketing, and money with its statements where the process card shows). The anon reads run under a 3 s statement timeout against 8 s for the logged area, so they are cancelled first when the database is slow; only a failed client_link_open shows 'unavailable', while each of the 14 task reads turns its error into an empty section, so the client sees nothing asked of them rather than an error. /c/[token]/assinar repeats the open and the 14 reads.
From scratch: client_link_view(token): one definer function that resolves the token once and returns the folder, its tasks and the brand (with the logo's storage path); the signed logo URL cached per firm for its lifetime.

### request-fanout-12 · The middleware matcher sends prefetches, server actions and API calls through the auth round trip
(performance · impact medium · effort small · removal candidate: no · confirmed)
The matcher excludes only static assets by folder or extension, so updateSession (one network getUser when a session cookie is present) runs for every RSC navigation, every Link prefetch, every server action POST, route handlers, robots.txt, sitemap.xml and the public site for a signed-in visitor. The menu disables prefetch for this very reason; the other links of the logged area do not.
From scratch: With local verification the middleware costs nothing wherever it runs; the matcher still skips prefetch requests (missing header next-router-prefetch) and paths that need no session.

### request-fanout-13 · Finance, attendance, filing queue and library loaders chain sequential awaits
(performance · impact medium · effort medium · removal candidate: no · corrected)
Loaders chain sequential awaits where one function could answer. /financeiro (6 pages share loadFinance) reads firm_finance_access a second time (layout + loader), then a wave of up to 9 slots (3-5 live per page), then 0-3 awaits in a row depending on the page (configuracao and contas up to 3, relatorios 1, home/lancamentos/conciliacao 0): 6-9 hops counting middleware and member context, about 0.7-2.0 s at 120-220 ms. /atendimento with a conversation is pulse, a wave whose readInboxRows is itself 3-5 hops deep, a wave of 7, then readThreadExtras (6) beside hiddenReminders (2 in a row): about 36-37 reads. /protocolo is pulse, queue, batches in a row, about 9 hops deep inside. /biblioteca is three steps (facts.ts:582, 599, 620), the second independent of the first. Seven screens read their pulse alone first (inicio, casos/[id], atendimento, marketing/funil, protocolo, marketing/conteudo, marketing/site) because rows and mark come from different transactions.
From scratch: One screen function per page returning rows and stamp from one snapshot, which removes the pulse-first hop and the race it guards against. A test counts each loader's calls against a fake client and fails above the budget.

### request-fanout-14 · Keep: the newest screens already read one to three functions that return the screen, all under the session client
(architecture · impact medium · effort small · removal candidate: no · corrected)
/tarefas (firm_task_board, plus firm_task_load on ?como=carga), /pessoas (2 reads), /numeros (3), /marketing/retomadas (1) and /trabalho-do-one (1) are read models in one wave. /marketing/funil is close but is 2-3 sequential hops: funnel_pulse alone, then firm_funnel + 3-4, then funnel_followup_states again when the address has no ?area=. Every page loader of the logged area reads tables with the session client under RLS; the service role appears in actions, jobs (including sweepWhileUsed fired from the dashboard layout), webhooks, API routes, the client link's logo, and in three loaders only to sign a storage URL after an RLS read (downloadUrl: /configurar and /inicio during setup via setup-state.ts:133, /marketing/conteudo via content-art/read.ts:31, one signing per logo in a loop). createServiceClient is named in 113 non-test files of apps/web/src; under app/(dashboard) outside action files only settings/billing/billing-server.ts. AAL is read from the session token locally (auth-js 2.110.0, GoTrueClient.js:4890-4911, no jwt argument at any call site). This is the shape the older screens should be brought to.
From scratch: The same: session client under RLS, one JSON function per screen, React cache for the viewer. Starting over, this would be the rule from the first screen, held by a call-count test.


## live-and-polling · What the browser does on a timer

**Summary.** ONE keeps screens current by polling only: no websocket or SSE exists. The client hook (useLiveRead) is well built, but what the timers ask for is heavy. The header's pending center, on every page, costs 18 PostgREST requests, about 4.4 s of database time and a Vercel function per tab per minute and per navigation. The "light" pulses are not counters: case_pulse hashes whole rows of 58 relations (piece texts included) and firm_pulse re-runs five of the home's heavy reads, so they cost 370 to 390 ms where simple reads on the same host cost 2 to 6 ms. A changed mark re-reads the whole route (50 call sites on the case). By my estimate polling is about half of the authenticated role's database time so far, with five users; 500 tabs would mean 114 to 228 requests and 24 to 48 database-seconds per second. Starting over: a version row per firm and per case kept on write, pushed over one realtime channel with a one-row poll as fallback, and each card re-read alone.

**The auditor's from-scratch design.** Keep the client hook (hidden tabs silent, one ask in flight, failure said, hot window after an action) and change what it reads and what a change does.

1. Versions kept on write: case_versions(case_id, org_id, v, topics) and firm_versions(org_id, v, topics), bumped by statement triggers declared on the columns a person sees, so a worker's claim never bumps. The pulse is a one-row read under RLS (2 to 6 ms on today's host). A pgTAP catalog test refuses a case-scoped table with no bump trigger.

2. Push with a poll as fallback: the same trigger broadcasts {kind, id, v, topic} on one private Supabase Realtime channel per firm, one socket per browser (shared between tabs). Ids and counters only, never client data, and no new vendor: the browser already calls this backend. Fallback: the version read every 60 s. Token links keep bounded polls. SSE on Vercel holds a function per tab; an SSE relay on the VPS works but is one more public service.

3. Refresh the card: one read per topic, cached by [case, topic, v]; first paint is one server read of all topics.

4. The header: attention items as rows kept on write; the badge is an indexed count read when the firm's attention topic moves.

Trade-offs: time-driven changes (a wait becomes late) need next_change_at and one client timer; a missed trigger is a stale screen, bounded by the test and the fallback; the version row is hot, so bump once per statement; sockets need a right-sized host. Estimate for 250 tabs: 4 requests and 0.02 database-seconds per second on fallback alone, against 114 and 24 today.

**Numbers.**
- Screens that follow a pulse (useLiveRead): 7 (case, home, attendance, filing queue, Funil, Conteúdo, Site)
- Websocket, SSE or realtime channels in the app: 0
- Pulse cadence: idle 20 s; 1.5 s for 30 s after an action; 2 s while busy; 4 s until 2 min after an action; 60 s after a failure
- case_pulse: 10,269 calls, mean 372 ms, max 7,853 ms, total 3,823 s
- firm_pulse: 1,243 calls, mean 392 ms, total 488 s
- firm_inbox_pulse / funnel_pulse / firm_content_pulse: 70 ms / 120 ms / 56 ms mean
- Simple reads on the same host: product_modules 2.0 ms, psc_providers 2.9 ms, notifications 6.1 ms, claim_filing_batch 8 ms
- Relations hashed by one case_pulse: 58 distinct, in 69 subselects, 40 as whole rows
- Redefinitions of case_pulse: 13 migrations (0096 to 0352)
- One pending-center tick: 18 PostgREST requests, 2 auth requests, 1 Vercel function, about 4.4 s of database time
- Idle home tab, per minute: 22 PostgREST requests, 5.6 s of database time (79% the header center)
- Case tab while ONE works, per minute: 49 PostgREST requests, 15.6 s of database time
- Attendance tab, per minute: 49 PostgREST requests, 6.5 s of database time
- Polling share of the authenticated role's database time: about 18,000 s of 36,791 s (about half)
- 500 tabs (250 to 500 visible), polling alone: 114 to 228 PostgREST req/s; 24 to 48 database-seconds per second
- Reads on a full refresh of the case: 50 call sites in load-case.ts, plus the layout's
- Sweeps that may run from a page view: 56 of 109, 150 s budget, once per 5 min per server instance, when the clock's mark is older than 15 min
- router.refresh() call sites: 156 in 84 files

**Open questions.**
- Infrastructure: does the host cut after() on the dashboard routes by duration (no maxDuration is declared there), and did a whileUsed round actually run on Vercel during the stall of 2026-12-08? Needs the Vercel logs.
- Infrastructure: Supabase Realtime's concurrent-connection quota on the plan the owner will choose, and its memory on the new host, before choosing push over the one-row poll.
- Request path: getMemberContext costs two auth.getUser round trips and four reads on every server action and render; every timer that goes through the app host pays it.
- Database functions: firm_today, firm_pending, my_task_attention, firm_team_waits and firm_team_attention cost 350 to 680 ms for firms of at most 24 cases; how they grow with a firm's stock was not measured.
- Residue: the test chat page polls every 2 s (test_chat_thread 5,947 calls) though the test chat is offered no longer since 2026-11-11.
- Costliest calls: track_product_event costs 264 ms a call (1,561 calls) from the browser; not a timer, not examined here.
- Request path: revalidatePath is written 272 times, so every write already re-reads the whole route in its own answer; per-card reads would need this changed too.
- Not measured: how often a case's or a firm's stamp actually changes per hour of ONE's work; the report infers it from the SQL and from call ratios (one full reading per 8 to 16 pulses, an upper bound).
- filing_pulse and firm_site_pulse have no entry in rpc_calls.json, so their cost is unknown.

### live-and-polling-1 · The header's pending center is the heaviest poller, on every page
(performance · impact high · effort medium · removal candidate: no · corrected)
PendingCenter calls the server action readPendingCenter at mount, on every pathname change, on opening its drawer, every 60 s while visible and on visibilitychange, on every page a firm member past the second factor sees (header.tsx:60). One tick is a Vercel function, 2 auth-server (GoTrue) getUser calls (middleware and getMemberContext) and 17 to 21 PostgREST requests (4 of the context, 11 single reads, 2 to 6 of readWaitingDecisions): about 4.4 s of database time by the sum of measured means. Its ten functions total 15,966 s; the center's share of their calls is an estimate of roughly 85 to 92% (since 0332: firm_team_attention 804 calls against the home-only firm_home_week 61), not something firm_pulse's 1,243 calls prove, since firm_pulse exists only since 2026-11-05. Per tick and in total it is the heaviest poller; per second, an active case screen's pulse (372 ms every 1.5 to 2 s) costs more than the center's 4.4 s per minute.
From scratch: Attention items kept as rows on write; the badge is an indexed count read once and again only when the firm's version for 'attention' moves. No timer, no read per navigation, one function instead of twelve.

### live-and-polling-2 · firm_pulse recomputes the home's heaviest reads to learn whether they changed
(performance · impact high · effort medium · removal candidate: no · confirmed)
The home's pulse is md5 over the full output of firm_today, firm_pending, firm_case_journey, firm_publication_acks and firm_team_waits plus three counts. It cannot cost less than the reads it wraps, grows with the firm's stock, and is asked every 20 s by each open home.
From scratch: firm_versions(org_id, v, topics) bumped by triggers on write; the pulse is a primary-key read of one row under RLS.

### live-and-polling-3 · case_pulse hashes whole rows of 58 relations, piece texts included
(performance · impact high · effort medium · removal candidate: no · confirmed)
The case's pulse is one md5 over 69 subselects on 58 relations; 40 of them serialize every column of every row (t::text). case_drafts carries template_body and approved_body, so each pulse detoasts and hashes every draft of the case. It is asked every 1.5 to 2 s while ONE works or after an action, every 20 s idle.
From scratch: case_versions(case_id, v, topics) bumped by statement triggers declared on the columns a person sees; the pulse reads one row. A catalog test fails when a case-scoped table has no bump trigger.

### live-and-polling-4 · A changed mark re-reads the whole route, never the card that changed
(architecture · impact high · effort large · removal candidate: no · confirmed)
All seven live screens answer a changed mark with router.refresh(): a Vercel function, the middleware, the dashboard layout (getMemberContext, gate, firm_finance_access) and every read of the page. On the case that is 50 call sites in load-case.ts, on the home about 25. A document checked by ONE re-reads deadlines, fees, courts and airlines.
From scratch: Each card reads through one function per topic, cached in the client by [case, topic, version]; a bump of one topic refetches that card alone. First paint is one server read returning all topics.

### live-and-polling-5 · Polling alone would need tens of database cores at 50 firms
(cost · impact high · effort large · removal candidate: no · corrected)
With 50 firms, 5 people and 1 to 2 tabs each, all visible at once (250 to 500 tabs; mix 40% home, 40% idle case, 20% attendance), polling sends about 114 to 228 PostgREST requests per second and asks 24 to 48 s of database time per second at the means measured on the swapping host (an upper bound: run alone the same reads took 80 to 300 ms), plus 8 to 17 auth requests per second (2 getUser per center tick, not 3) and 2.6 to 5.3 million Vercel functions a month over about 176 working hours.
From scratch: Push over one channel per firm with a one-row version poll as fallback: about 4 requests and 0.02 database-seconds per second for 250 tabs, zero while nothing changes.

### live-and-polling-6 · About half of the authenticated role's database time so far is polling
(cost · impact high · effort medium · removal candidate: no · corrected)
Since 2026-10-21 the ten attention functions used 15,965 s and the five pulses 4,402 s. Most attention calls (likely over 85%, not strictly bounded before 2026-11-05) come from the header center, which reads on a 60 s timer and also at every change of screen, return to the tab and opening of its drawer; the pulses include one call per server render of the home and of the case. Together these background reads are about 18,000 s of the authenticated role's 36,791 s, a quarter of all database time, with five users; the timer's own share cannot be split from the statistics.
From scratch: Nothing on a timer computes a reading. Timers, where any remain, read a version row.

### live-and-polling-7 · The mark moves for worker bookkeeping the screen does not show
(performance · impact medium · effort medium · removal candidate: no · corrected)
case_pulse hashes whole rows of case_drafts, case_documents, flight_checks and proceeding_tracking, so their workers' claim columns (work_claims, work_claimed_at, work_attempts, processing_claimed_at, processing_attempts), which the screen never reads, move the mark and force a full re-read at each claim and release. The case_advances fields (claimed_at, checked_at, woken_at, after) and the statements' work_claimed_at are shown by the screen (ONE looking, looks soon, last checked), though a parked case's checked_at = now() every 360 minutes re-reads an open screen for a label alone. firm_pulse moves on any event or update of any case of the firm. Rate of stamp changes: not measured.
From scratch: Bump triggers fire only on 'update of' the columns a card shows; ONE at work is its own small topic, never a reason to re-read the case.

### live-and-polling-8 · sweepWhileUsed can run 56 sweeps inside a page view, and fires when the database is slow
(risk · impact medium · effort small · removal candidate: no · corrected)
When the clock's mark is older than 15 minutes, or cannot be read at all (a failed read counts as silent), any dashboard render, center tick, client-link, agreement or test-chat request starts an after() that runs the 55 of about 107 sweeps flagged whileUsed (15 with AI tasks), whatever their schedule, starting them for up to 150 s on the Vercel function, once every five minutes per instance. The clock writes its mark to the same database after its round, stamped with the slot's start, so beats longer than 300 s make an alive clock look silent for part of each cycle. Whether a round ran on 2026-12-08, and whether the host cuts after() by duration, is not verified.
From scratch: The clock marks its beat before the round, from its own host's health; the fallback lives outside the request path (a second scheduler), never on a page view, and backs off when the database is slow.

### live-and-polling-9 · The attendance screen asks its pulse every 2 seconds for as long as it is open
(performance · impact medium · effort small · removal candidate: no · confirmed)
InboxView passes busy: true always, so a visible attendance tab asks firm_inbox_pulse 30 times a minute whether or not anybody is writing, and every 30 s while hidden when browser notices are on without push. An attendant's tab open eight hours is about 14,400 calls and 1,000 s of database time a day.
From scratch: A chat is the case for push: the firm's channel carries 'conversation X has a new message', and the thread alone is read.

### live-and-polling-10 · One view of the home computes four heavy reads three times and six twice
(waste · impact medium · effort small · removal candidate: no · confirmed)
On /inicio the page reads firm_today, firm_pending, firm_publication_acks and firm_team_waits; firm_pulse, read first by the same page, runs them again inside; and the pending center's mount reads them a third time with six other attention functions the page also read. The pulse then repeats five every 20 s and the center ten every 60 s.
From scratch: One reading of the firm's attention per version, shared by the home, the header and the mark.

### live-and-polling-11 · The pending center's tick grows with every feature
(architecture · impact medium · effort medium · removal candidate: no · corrected)
Each feature that asks something of the firm appended one more RPC to the every-minute tick of the pending center (ten RPCs now, comments citing 0102 to 0332). Averaged over the statistics window a tick or home view cost about 1.9 s of database time (15,965 s / 8,549); a tick with all ten costs about 4.3 s by the sum of their lifetime means, an estimate, not a measurement of today. One tick fires 13 requests at once (10 RPCs, 2 reads of approvals, 1 of psc_providers) into a PostgREST pool of 10, so one visible tab nobody touches can fill the pool once a minute; a hidden tab asks nothing.
From scratch: A new feature inserts rows into the attention table; the header's read does not change and does not get slower.

### live-and-polling-12 · The hash pulse must be rewritten for every card and still missed tables
(quality · impact medium · effort medium · removal candidate: no · corrected)
case_pulse was created in 0096 and redefined in 12 later migrations and firm_pulse redefined in 3, each time to add what a new card reads, because the mark is a hand-kept list; the audit of 2026-11-25 (0298) found nine tables and one state the case screen read and the mark left out, and 0316 found more. firm_today's 12 definitions are the growth of the home's read (10 predate the pulse), not mark upkeep. The hash costs far more per ask (372 ms mean) than a kept counter would, and is no more complete; a trigger counter would also be a hand-kept list per table and would need another way to follow what changes with time alone or per viewer, which the hash covers today.
From scratch: A generic bump trigger attached to every table that has case_id, with a pgTAP catalog test that refuses a case-scoped table without it.

### live-and-polling-13 · The case screen discards the pulse's own answer about ONE at work
(ux · impact low · effort small · removal candidate: no · corrected)
case_pulse returns advance (running, due, waiting_since, checked_at) beside the stamp; the case screen keeps only the stamp (case-view.tsx:195-201) and learns advance from the full server re-read. That delays only the two lines 'ONE is looking at the case' / 'looks again soon' (now.ts:401-407); the other 17 sources of 'ONE at work' (documents, drafts, filings, readings) need the re-read anyway. due and running also change with time without moving the stamp, so the discarded answer is the only one that would show it.
From scratch: The pushed message carries the small state itself (ONE started, ONE finished); the top updates with no read at all.

### live-and-polling-14 · Timers make three auth-server round trips a minute per tab
(performance · impact low · effort small · removal candidate: no · confirmed)
The bell calls supabase.auth.getUser() (a network request to the auth server, which shares the 426 MB host) before each read of notifications, though RLS already limits the rows; each center tick adds two more (middleware and getMemberContext). Returning to a tab fires the center, the bell and the pulse at once.
From scratch: The browser reads its session locally; the database's RLS is the check. No timer goes through the app host.


## background-work · The clock, the sweeps and the workers

**Summary.** Background work is a polling design that changed host three times (Inngest crons, an Inngest tick on Vercel, a clock on the VPS) without changing shape. 105 sweeps run 16,841 times a day, serially, each asking PostgREST "is anything due?", and three more VPS processes ask every 5 to 10 s. Of the service role's 1,223,297 requests in 48 days, 35.5% are those three loops, 47.6% are sweep polls and 13% are config reads repeated each round; about 4% did work. Polls and loops took 29,219 s, 41.6% of all database execution time. An idle day costs about 70 thousand requests (estimate) against 6,500 a day by signed-in users. The claims themselves are sound (skip locked, tickets, no double send found) and stay. The beat is one serial lane with no per-call timeout and no memory of what ran; the app's fallback rounds can pile onto a stalled database; the nightly backup makes about 310 reads and 310 uploads into the same project it backs up and has no restore path. Starting over: one jobs table, enqueue in the transaction, NOTIFY, one worker on a direct connection: about 3 thousand statements on an idle day.

**The auditor's from-scratch design.** One durable queue, one worker, no polling over HTTP. Table jobs(id, kind, org_id, key, payload, run_at, state, attempts, locked_until, last_error), unique (kind, key), partial index on run_at for queued rows. enqueue_job() is called inside the domain function that creates the work, in its transaction, and does pg_notify. One worker on the VPS holds a direct Postgres connection (session mode, for LISTEN), never PostgREST: it sleeps until NOTIFY or the next run_at, claims with for update skip locked, and runs lanes with their own concurrency (messages, AI with a per-firm cap, court browser, render); LibreOffice and Chromium are sidecars started on demand. The web host only enqueues and answers: soon(), sweepWhileUsed() and the three poll loops go. Claim-then-send stays, once instead of 52 times: the key makes a second enqueue a no-op, locked_until is the stale rule, attempts and backoff are columns, a dead job is a row the operator sees; vendor sends keep their outbox row and every handler its audit event. Of today's 105 sweeps about 60 are events, about 25 are due at a moment known when the fact is written (a job with run_at), about 20 are truly periodic (cron rows with next_run, so late never means dropped). Idle day: about 3 thousand statements against about 70 thousand requests. Backup: pg_dump from the VPS to storage outside the project, one object a night, restore tested monthly; market data as nightly aggregates. Without a rewrite, in order: loop back-off, one sweeps_with_work() call per beat, backup off the beat, beat mark at start plus timeouts, delete Inngest.

**Numbers.**
- Sweeps declared: 105 (45 every 5 min, 14 every 10, 13 every 15, 9 every 30, 7 hourly, 17 daily); 55 with whileUsed
- Sweep runs per day: 16,841
- Service-role requests since 2026-10-21: 1,223,297 (33,216 s) against 313,044 by signed-in users (36,791 s)
- Share of service-role requests: three VPS loops: 434,564 (35.5%), 6,756 s
- Share of service-role requests: sweep polls: 581,997 (47.6%) over 116 distinct functions, 22,463 s
- Share of service-role requests: repeated config and table reads: 158,962 (13.0%), 926 s
- Service-role requests that did work: about 48 thousand (3.9%): record_market_day 18,194 + 29,580 others
- Database time spent on polls and loops: 29,219 s = 41.6% of 70,268 s (all roles)
- Requests polling features whose tables are empty today: 274,714 (6,544 s)
- Idle day today: about 70 thousand requests (about 25 thousand from the clock, about 47 thousand from the three loops); estimate
- Signed-in users' requests per day: about 6,500
- Queue functions in the database: 52 claim_*, 30 *_owed, 27 *_due, 21 reserve_*
- soon() call sites: 64 in 54 files; sweepWhileUsed() called from 7 places
- Round trips in an idle beat: about 66 at a plain 5-minute beat, about 118 at :00 and :30 (81 sweeps due); 13 to 25 s at 200 ms each; estimate
- reserve_client_notices: 20,706 calls, 124.6 ms mean, 2,580 s; client_notices holds 1 row
- Backup per night: about 310 table reads and 310 uploads, 132 of them empty tables; 254 s; 7,045 objects and 104.6 MB kept for 30 runs
- market_decisions: 86,607 rows, 61.7 MB with indexes (heap 28.0 MB, 8 indexes 33.7 MB) = 42% of the 146.8 MB database
- VPS containers: 5 always on, memory limits 5.15 GB in all plus 2 GB shm
- Inngest leftovers: 22 lines of package, 1 route, 1 deploy step, 30 test files mocking a removed sendEvent, inngest 3.54.2 in the lockfile
- Idle day starting over: about 3 thousand statements on one persistent connection (1,440 safety polls, about 200 cron runs, about 1,000 time scans); estimate

**Open questions.**
- Not verified: the clock's log on the VPS (beat durations, which daily sweeps were dropped on 2026-12-08, whether whileUsed rounds ran during the stall). The findings on dropped slots and on the fallback piling up are deduced from the code.
- Not verified: where the VPS is. If it is in Brazil, every one of the clock's calls pays the 120 to 220 ms to Virginia, which is what the 13 to 25 s floor of a beat assumes; a database in São Paulo would cut that floor by itself.
- Not verified: which function time limit applies to after() on the Vercel Hobby plan, and so how often a work started by soon() is cut and waits for its claim to go stale.
- Not verified: whether PostgREST spreads the clock's serial calls over all 10 pool connections. If it does, the clock keeps about 130 queue functions and their tables' catalog entries cached in every backend, which would add to the memory per connection measured in host-facts (1.5 MB fresh, 18 MB after the home). For the database-host auditor.
- Owner's decision: where backups live outside the Supabase project, and whether the market decisions need a backup at all, since they can be read again from the DJEN.
- Owner's or operator's step: delete the app in Inngest's dashboard so the route, the deploy step and the key can go.
- For the database-functions auditor: filing_access_owed (230 ms, every 5 min), prepare_djen_case_reads (287 ms), claim_pax_document_readings (73 ms on an empty table) and team_unused_documents (3.7 s) are slow for what they find.
- For the bundle auditor: the dashboard layout imports while-used.ts, whose dynamic import of registry.ts pulls every worker (58 imports) into the logged area's server bundle; registry.test.ts allows 60 s to load it.
- For the residue auditor: 30 test files mock @flyee/jobs sendEvent, an export that no longer exists.
- For the schema auditor: market_decisions has 33.7 MB of indexes over a 28 MB heap; the queues are state columns spread over domain tables, one design per feature.
- The service role read `profiles` 30,703 times; the caller was not traced.
- Process note: while counting sweeps, two scratch files were written to the shell's /tmp and deleted at once; apart from the report in out/, nothing else was written and the repository was not touched.

### background-work-1 · About 96% of background requests ask a question answered with nothing
(architecture · impact high · effort large · removal candidate: no · corrected)
About 83% of service-role requests are polls answered with nothing (434,564 from the VPS loops, roughly 536 to 582 thousand from the sweeps' first questions, by name), and about 13% more are config re-reads that do return data (prompt_versions, platform_settings, profiles, ai_providers_down); only about 4 to 6% did work. Service role is not only the clock: it includes the app's webhooks, test chat and work done right after an answer.
From scratch: One jobs table (kind, key, run_at, state, attempts, locked_until); the domain function enqueues in its own transaction and NOTIFYs; one worker on a direct connection sleeps until NOTIFY or the next run_at. Interim: one sweeps_with_work() call per beat so an idle sweep makes no call.

### background-work-2 · Three VPS loops poll every 5 to 10 s: 35.5% of service traffic for 13 pieces of work
(waste · impact high · effort small · removal candidate: no · confirmed)
conversor.ts (5 s), navegador.ts (10 s, two calls, plus a beat mark each 60 s) and artes.ts (5 s) each ask the database for work in a loop of their own. Together 434,564 requests, about 47 thousand a day at today's rate (estimate), for tables that hold 1 firm brand, 6 filing batches, 0 court login uses and 6 arts. They exist because the app has no way to wake a process on the VPS.
From scratch: No poller per service: the one worker is woken by NOTIFY and calls Gotenberg or Chromium as sidecars. Today, with no rewrite: back the idle wait off to 60 s or have one worker_wants() call serve the three; about 45 thousand requests a day gone.

### background-work-3 · 274,714 requests polled features whose tables hold no row
(waste · impact medium · effort small · removal candidate: no · corrected)
The listed front functions of features whose tables are empty today were called 263,804 times (6,026 s); 145,469 (4,223 s) of these came from sweeps and 118,335 from the court-browser loop already counted in the VPS loops. Empty today does not mean unused in the window: interviews, template imports, agency documents and flight alerts each ran real work 26 to 52 times and their rows were removed since. The sweeps run with no check that any firm has rows for the feature.
From scratch: A feature nobody uses enqueues nothing, so it costs nothing. A module's periodic work is scheduled only for firms that have the module, which is also the owner's rule of 2026-12-05.

### background-work-4 · A beat is one serial lane with no timeout: latency floor, head-of-line blocking, platform-wide caps
(performance · impact high · effort medium · removal candidate: no · corrected)
A beat is one serial lane: the 200 s budget only stops new sweeps and new claims, AI work of minutes runs inline, and the per-round caps (2 drafts, 3 documents, 5 turns) are platform-wide. The client sets no fetch timeout, but a database call is cut near 8 s server-side, so the 200 to 500 s beats seen are many slow sequential calls plus a long sweep (backup, 254 s) during the stall, not a proven hung call. An idle beat is about 60 to 66 round trips (about 10 to 17 s, estimate). This is the floor for leftovers only: work a person waits on runs right after their answer (soon).
From scratch: Worker with lanes and their own concurrency (messages, AI with a per-firm cap, court browser, render), a timeout on every call, and a direct connection in the database's region, so idle costs no round trips and one firm's draft never delays another's message.

### background-work-5 · The fallback rounds on the web host can pile onto a stalled database
(risk · impact medium · effort small · removal candidate: no · confirmed)
clock_beat is written at the end of a beat with the slot's start time. When beats exceed 5 minutes every other slot is dropped, so for part of each cycle the mark is older than the 15 minutes that mean 'silent' while the clock is alive. Each warm Vercel instance then runs the 55 whileUsed sweeps for up to 150 s after a response, through the same 10-connection pool the users need. Deduced from the code; no log was read.
From scratch: No fallback on the web host: the worker is the only executor and a watchdog restarts it. Today: write the mark when a beat starts and refresh it while it runs, or drop sweepWhileUsed.

### background-work-6 · The nightly backup: about 620 requests, same project, no snapshot, no restore
(risk · impact high · effort medium · removal candidate: yes · corrected)
The 03:00 sweep runs about 310 selects on one direct Postgres connection (not PostgREST) and about 311 storage uploads, 132 of them empty archives, into the same project's bucket: no DDL, no snapshot, no restore code. It runs first at 03:00 and, at 254 s, every other sweep of that beat is skipped. Not a removal candidate: the approved plan keeps it, and on the free size it may be the only copy (not verified). Move it off the beat and out of the project, and skip empty tables.
From scratch: pg_dump in custom format from the VPS, vault and test-chat data excluded, one object a night stored outside the Supabase project, and a monthly restore into the embedded Postgres the tests already use. Run as its own job, never inside the lane that sends messages.

### background-work-7 · The schedule has no memory: a beat that overruns drops daily and hourly sweeps
(risk · impact medium · effort small · removal candidate: no · confirmed)
The clock picks the next slot from the wall clock and a daily sweep is due on one exact minute. A beat that runs past the next mark skips that slot for good, with no record and no catch-up. Four daily sweeps sit on adjacent slots (05:40, 05:45, 05:50, 05:55). In the nine-hour stall of 2026-12-08 the daily sweeps from 04:20 to 10:20 whose slot fell inside an overrunning beat did not run. The only trace of any run is the container log.
From scratch: Periodic work is a row with next_run: late means delayed, never dropped, and every run leaves a row the operator can read in /admin. Today: a last_run per daily and hourly sweep, run when last_run is before the latest slot.

### background-work-8 · Every work has three entry points and its own queue; the web host is the worker
(architecture · impact medium · effort large · removal candidate: no · corrected)
Work starts from soon() (63 call sites in 53 files), from its sweep and, for the 55 whileUsed sweeps of 109, from sweepWhileUsed; 52 claim_* functions. AI calls of up to 240 s run inside a web function, after a 5.5 s sleep for a turn. A killed function leaves no line of the app, only its claim until the stale rule. In the clock soon() schedules nothing (5 sites run inline instead): a case-advance follow-up waits for the next beat, while publication triage usually runs later in the same beat.
From scratch: The request enqueues in its transaction and answers; NOTIFY wakes the worker in under a second. One entry point, one stale rule (locked_until), one attempts column. The 5.5 s debounce is run_at = now() + 5.5 s on a key per conversation.

### background-work-9 · Sweeps that loop per firm: client notices cost 2,580 s for one notice
(performance · impact medium · effort medium · removal candidate: no · corrected)
client-notices calls notice_firms and then reserve_client_notices once per firm with a notice kind on (about 2.8 calls a round here, not 5), every 10 minutes; each call runs notice_candidates (20.9 kB of PL/pgSQL) whether or not anything is due or the hour allows sending. It is the fifth costliest function reached by RPC (2,580 s) and grows linearly with firms. bill-reminders has the same shape (every 30 min, only firms with the reminder on). usage-meter does not: it is one batched RPC (record_usage_day, 50 firms a call, looping inside the database, hourly). client_notices holds 1 row today, but its rows cascade with deleted cases, so how many notices were sent in the window is not known.
From scratch: A notice is a job with run_at, written when the hearing, deadline or bill is written and rewritten when it changes. Nothing is recomputed per firm on a timer; the sending hours are part of run_at.

### background-work-10 · The market capture made 42% of the database, for 30 cases
(cost · impact medium · effort medium · removal candidate: no · corrected)
market-reading runs every 5 minutes for the platform: three calls when idle and up to four DJEN day reads with a record each. It produced market_decisions: 86,607 rows (81% of all rows), 61.7 MB with 8 indexes (33.7 MB of indexes over a 28 MB heap), 40% of the 153.9 MB database (not 42%). The data is public and can be read again, yet the daily backup (03:00) copies it whole. It serves the passenger module: the forecast, the hearing guide (0246), the intake's answers (0249) and the Radar's passenger map (0366, 0376).
From scratch: A nightly increment per court the firms litigate in, kept as aggregates by court, unit, judge, airline, problem, result and month, read only for firms with the module, and left out of the backup or dumped weekly.

### background-work-11 · Inngest is gone in function and still present in eight places
(waste · impact low · effort small · removal candidate: yes · corrected)
Since 2026-11-14 Inngest runs nothing. What remains: packages/jobs (20 lines of source, isInngestConfigured unused), the route /api/inngest serving an empty list and its entry in the middleware's public list (middleware.ts:36), the deploy step that PUTs it up to five times, the dependency in apps/web/package.json:45 and next.config.mjs:41, an unused dependency in packages/backup/package.json:16, INNGEST_* in .env.example and docs/DEPLOY.md, inngest 3.54.2 with @inngest/ai in the lockfile, and 30 test files mocking a sendEvent that no longer exists. INNGEST_SIGNING_KEY on Vercel and the bundle size were not verified. No meaningful runtime cost; the route's only stated reason is the sync, so once the app is deleted at Inngest (the owner's step) all of it can go.
From scratch: No third-party job runner. The queue is a table in the database the platform already has, and the worker is the process on the server the platform already has.

### background-work-12 · firm-files-copy doubles the files inside the project it is meant to protect
(cost · impact low · effort small · removal candidate: yes · confirmed)
Migration 0205 added a second private bucket in the same Supabase project, two tables (file_copies, file_copy_removals), a trigger and a sweep that copies each file and removes the copy when the file's record goes. It doubles storage (57 objects, 16.7 MB each side) and protects only against one object deleted by mistake, as the project's own log says. The erasure reaching the copy is well done and worth keeping in any replacement.
From scratch: Files synced to storage outside the project by a nightly job on the VPS, with the same rule that an erasure reaches the copy; inside the project, nothing is stored twice.

### background-work-13 · Five always-on containers and four bundles of the same code for occasional work
(cost · impact medium · effort medium · removal candidate: no · corrected)
The VPS runs five containers that never stop (clock, ONE's browser, converter, Gotenberg with LibreOffice, art drawer), with memory ceilings of 5.15 GB in all (the two 1 GB shared-memory areas count inside those ceilings, and actual use was not verified; Chromium is launched only at the first job and then kept). Four Node entry points are bundled from the same code (build.mjs:70-74). Three of the five are their own pollers (browser every 10 s, converter and art drawer every 5 s), which is why they and Gotenberg stay up for 1 letterhead, 6 batches and 6 arts so far. The measured cost is at the database: their four claim calls are 434,564 of the 1,542,967 PostgREST requests (28%) and 6,756 s of the 70,268 s of execution (9.6%).
From scratch: One worker process with lanes. LibreOffice and Chromium are started when a job of their kind is claimed and stopped after an idle period; the filing browser keeps its own lane so a filing never waits behind an art.

### background-work-14 · Sweeps re-read configuration every round: 159 thousand reads
(performance · impact low · effort small · removal candidate: no · corrected)
Sweeps re-read facts that change only when the operator publishes: five sweeps read prompt_versions before claiming (four every 5 minutes, publication-actions every 10; 48,073 reads, 65 s in all) and market-reading reads the thesis catalog every 5 minutes (7,099 reads, 7 s). That is about 55 thousand reads and 72 s of database time in 48 days, about 0.1% of the total: a round trip each, not a load. aiProvidersDown's 30 s in-process cache (health.ts:28-33) is the pattern that would remove them. The newsletter read (9,656) is the sweep's due check on an empty queue, not configuration. The service role's 35,713 platform_settings statements (785 s, 22 ms mean) are mostly heartbeat writes, not configuration reads: ONE's browser upserts court_browser_beat every 60 s and the clock upserts clock_beat every beat (an estimated 26 thousand of them, from the browser's 118,330 idle polls at 10 s and 24 days of beats). The 159 thousand total could not be re-derived: the figures given sum to 116,448.
From scratch: The worker holds configuration in memory and refreshes it on a NOTIFY sent by the function that publishes a version or changes a setting; a job handler reads it only when it has a job.


## frontend-weight · What ships to the browser

**Summary.** The logged area is a client-rendered app wearing a server-rendered coat: 90% of its component lines are "use client", pages are server loaders feeding one client view, and the shell returns null until React mounts, under a white overlay, so no page content is in the HTML. Every page (public site and passenger link included) also pays for the whole message catalog inlined in the HTML (996 KB, 250 KB gzip, measured), one 607 KB stylesheet of template overrides, and MUI with Emotion, a runtime styling engine the code itself never uses (3 sx, 0 styled, 7,243 className). The dashboard shell adds all 431 icons through the menu's registry (about 250 KB gzip, measured on sources). Estimated first load of /inicio: about 1.1 MB compressed, 4 to 5 MB to parse (no production build exists; totals are estimates, parts are measured). None of this depends on the small database host. Starting over: server components by default with client islands, Tailwind and tokens over headless MIT primitives, icons and strings rendered on the server, three root layouts, a static public site, and a budget of about 220 KB for the home. Worth keeping: tokens, Tailwind vocabulary, the lean marketing layer, per-icon imports, lazy module code.

**The auditor's from-scratch design.** Keep Next.js App Router, React 19, Tailwind 4, the design tokens, next-intl, Phosphor, pt-BR, the accessibility bar and the no-paid-licence rule; change the rendering model and drop MUI with Emotion.

1. Three root layouts by route group (public site, links by token, logged area). The site is static HTML revalidated by tag; the site and the links get no theme, toast or menu provider and no catalog.
2. Server components by default. A page streams each card under its own Suspense, so content is in the first bytes and a slow read costs one card. Client islands only for interaction: forms, panels, composer, editors. Liveness is one small island calling router.refresh(). Mutations are server actions.
3. One styling system: Tailwind and tokens over headless MIT primitives (Base UI, Radix or React Aria), wrapped once in about 35 project components.
4. Tables rendered on the server with sort, filter and page in the URL; charts as server SVG; native date inputs; own masks.
5. Icons as inline SVG rendered on the server; the menu maps its ~40 names explicitly.
6. Strings resolved on the server; an island receives props or a picked namespace.
7. Panels, dialogs and tabs load on first open.

About 200 to 250 client files and 80 to 90 thousand lines (today 517 and 146 thousand). Budget in gzip, checked in CI: public page 115 KB JS; token link 150; logged shell 170; ordinary screen +30 to 60; case and attendance +120; first load of the home about 220 KB against an estimated 1.1 MB today.

**Numbers.**
- Client files and lines: 517 files, 146,107 lines
- Client share of the logged area: 288 of 407 .tsx files; 106,149 of 118,110 lines (90%)
- Server components under (dashboard) that are not page, layout or loading: 1
- Message catalog shipped in every HTML document: 996 KB minified, 250 KB gzip, 230 KB brotli
- Keys in the flat 'product' namespace: 13,045 keys, 941 KB (94% of the catalog)
- Icons in the shell through the registry: 431 icons; 979 KB raw / 180 KB gzip of Phosphor definitions plus 360 KB / 68 KB gzip of Nexture fallbacks
- Icon names actually used as data: about 42 (37 in menu-items.ts)
- sx / styled / className uses: 3 / 0 / 7,243
- Box / Typography / Grid elements: 2,733 / 1,971 / 551
- Override CSS: 48 files, 7,403 lines, 185 KB source; compiled stylesheet 607 KB (dev), about 48 KB gzip
- Override CSS for components or packages never used: about 1,190 lines
- First-party code statically reachable from the dashboard shell: 679 files, 35,270 lines, 1,448 KB source (144 non-icon files: 589 KB without comments, 150 KB gzip upper bound)
- Own code of /casos/[id] beyond the shell: 185 files, 51,347 lines, up to 328 KB gzip
- Own code of /inicio beyond the shell: 102 files, 26,571 lines, up to 171 KB gzip
- On-demand client imports in the whole app: 8 (4 next/dynamic)
- Dependencies with no live import: 6: @vidstack/react, react-dropzone, zod, @mui/x-tree-view, @mui/x-date-pickers, dayjs
- Estimated shell JavaScript (every dashboard page): 650 to 750 KB gzip (estimate)
- Estimated first load of /inicio: about 1.1 MB compressed, 4 to 5 MB to parse (estimate)
- Estimated public page: 220 to 260 KB gzip JS + 250 KB gzip catalog in HTML + 48 KB CSS (estimate); the marketing layer's own client code is 15 KB gzip
- Client lines that could render on the server: 60 to 65 thousand of 146 thousand, about 40% (estimate)

**Open questions.**
- No production build exists on the machine: a single 'next build' with its route table (or @next/bundle-analyzer) would replace my estimates of the shell (650 to 750 KB gzip) and of each route with real numbers. Who runs it, on a machine with memory to spare?
- Whether the second NextIntlClientProvider in app/[locale]/layout.tsx duplicates the catalog in the Flight payload of public pages or React dedupes it: not verified.
- Hydration time on a real mid-range phone was not measured; the cost of Emotion over 2,733 Box and 1,971 Typography elements is reasoned, not timed.
- Request path dimension: the root layout's headers() call makes every public page a function invocation with reads in the marketing layout (support channels, launch stage, legal entity); with a static site these would run at revalidation only.
- Timer dimension: useLiveRead answers a change with router.refresh(), which re-runs the whole page's reads and re-sends its state as Flight props (156 router.refresh() call sites); a server-rendered page makes that refresh cheaper to apply but not to compute.
- UX dimension: the case screen mounts every tab hidden on purpose so nothing typed is lost (case-view.tsx:566, the owner's canvas of 2026-11-25); loading a tab on first show keeps that promise, but the owner's canvas should be read before changing it.
- Residue dimension: apps/web/.next-2fa and .next-verify are leftover build folders; next.config.mjs:16 still names MUI X Premium; 330 Nexture icon files are unreachable; theme options and palettes other than theme-blue were not audited here.
- Is the operator console (16 screens on MUI X Data Grid through components/data-grid/data-table.tsx) worth keeping on the grid, as an internal tool exempt from the budget, while /casos moves to a server-rendered table?
- The marketing layout mounts SupportWidget, CookieConsent, MarketingTrackers and MarketingAnalytics on every public page; their weight and what third-party scripts they load were not measured.

### frontend-weight-1 · The logged area's page is not in the server HTML, and a white overlay hides the wait
(ux · impact high · effort small · removal candidate: yes · corrected)
On a full document load, no dashboard page content is in the server HTML: ContentWrapper returns null until its mount effect, and the header renders a stub. The server still runs the page and its reads (they go out as Flight data). A white fixed layer covers every non-public document (dashboard, sign-in, checkout) until the earliest of React hydration (InitialLoaderGuard), readyState complete + 300 ms, or 5 s, so in practice until hydration; content then needs a second render. Navigation inside the logged area is not affected: there the 50 loading.tsx files and the shell's Suspense do work. The mount gate is template residue and removable.
From scratch: No mount gate and no overlay: the shell is a server component, each card streams under its own Suspense, and the first bytes already hold the page's frame and content.

### frontend-weight-2 · The whole message catalog is inlined in every HTML document
(performance · impact high · effort medium · removal candidate: no · corrected)
The root layout passes the whole catalog (996 KB minified, about 250 KB gzip) to NextIntlClientProvider, so by Next's serialisation of client props it goes into every full HTML document (not measured in a build; not resent on client navigation; the second pass in app/[locale]/layout.tsx is probably deduplicated, not verified). 'product' is one flat namespace of 13,045 keys and 96% of the bytes, so the dashboard and the passenger link cannot be subset as built. The public site can: its client components ask only for 'marketing' (23 KB), and sign-in only for 'auth' except complete-profile, so a pick by namespace there is a small change.
From scratch: Strings are resolved on the server (getTranslations in server components). The catalog is split by area; a client island gets its strings as props or a picked namespace of tens of keys. Public pages carry none.

### frontend-weight-3 · The menu's icon registry puts all 431 icons in every dashboard page
(performance · impact high · effort small · removal candidate: no · confirmed)
icon-registry.tsx imports every icon into one object keyed by name and is imported by the shell's menu, so nothing can be tree-shaken: 310 Phosphor glyph definitions (six weights each, two used) and 101 Nexture fallback SVG components ship on every dashboard page. About 42 names are used as data.
From scratch: Icons render on the server as inline SVG, one import per icon. The menu maps its ~40 names explicitly; an operator-typed module icon is resolved on the server. No registry reaches a client bundle.

### frontend-weight-4 · Every screen is a server loader handing its state to one client view
(architecture · impact high · effort large · removal candidate: no · corrected)
Under app/(dashboard), 288 of 407 .tsx files are client and hold 105,128 of 109,388 lines (96%); the only server components are pages, layouts, loading files and settings-menu.tsx. All 64 views are client. home-view.tsx is 1,046 client lines with no useState or useEffect, client only for useLiveRead, three refresh buttons and a period toggle. 156 router.refresh() sites re-run the page's and layout's server reads. The share that needs no JavaScript is not derivable from the counts: files under 1 interaction per 100 lines hold 8 to 11% of client lines, and most presentation is MUI, which is client code wherever it is composed, so the 40% figure is an unsupported estimate.
From scratch: Server components by default; client islands only for forms, panels, the composer and editors: about 200 to 250 client files and 80 to 90 thousand lines. Liveness is one small island calling router.refresh().

### frontend-weight-5 · The public site and the passenger link pay for the dashboard's root, and no page can be static
(performance · impact high · effort medium · removal candidate: no · confirmed)
One root layout wraps every route in Emotion's cache provider, the MUI theme provider, the full catalog, the dashboard's menu state, and notistack. The marketing layer's own client code is about 15 KB gzip, but a public page is estimated at 220 to 260 KB gzip of JS plus 250 KB of catalog. The root layout also calls headers(), so every public page is rendered per request.
From scratch: Three root layouts by route group (site, token links, logged area). The site is static HTML revalidated by tag, with no theme, toast or menu provider: about 115 KB JS, the framework's floor plus small islands.

### frontend-weight-6 · A runtime CSS-in-JS engine runs only to inject defaults that a stylesheet then overrides
(architecture · impact medium · effort large · removal candidate: no · corrected)
The code writes 3 sx props and no styled(); it styles with Tailwind (8,595 className uses) and 42 CSS files (6,925 lines, 1,480 @apply) that repaint .Mui* classes. Emotion runs for MUI's own default and structural styles only (the stylesheet repaints the look, not the structure of Modal, Popper, Tabs, DataGrid or pickers). Box (3,089 uses, none with sx) and Typography (2,090, 2,025 with a variant) go through the styling engine with no style of the app's own.
From scratch: One system: Tailwind and tokens, no Emotion. Accessibility from headless MIT primitives (Base UI, Radix or React Aria) wrapped once in about 35 project components; the override folder becomes a few hundred lines.

### frontend-weight-7 · The shell statically imports panels and domain libraries for actions behind a click
(performance · impact medium · effort small · removal candidate: no · corrected)
The dashboard shell's static client graph reaches 144 first-party files beyond icons (23,365 lines). The add-menu's deadline, hearing, bill and new-person panels are static imports and ship in the layout's chunks, fetched once per full load, whether or not opened. The large domain modules (lib/cases/cases.ts, lib/firm/pending.ts, publications.ts, rules/deadlines.ts) are reached for a few helpers each (cases.ts for caseLabel alone), so most of them is tree-shaken; 150 KB gzip is a ceiling from source sizes, not a measured download (no build was run).
From scratch: The shell is a server component with small islands (search, bell, add menu); every panel and dialog is loaded on first open; shared constants live in small modules apart from heavy logic.

### frontend-weight-8 · Screens load code for parts the person does not open: 8 lazy points in the whole app
(performance · impact medium · effort medium · removal candidate: no · corrected)
There are 8 lazy points in the whole app (4 next/dynamic calls in 3 files, plus on-demand imports of the table PDF writer twice, GSAP and the support widget's client). The home statically imports the setup wizards (inicio/page.tsx:2,4). The case screen mounts every tab's panel hidden, a recorded decision (ARCHITECTURE.md: anchors find a card, nothing typed is lost), so all its cards load at once. Of 56 panel/dialog/drawer files (17,786 lines), 54 are static imports. Closures: home about 101 files / 26.5k lines, case about 176 / 50.7k beyond the shell; the gzip figures are ceilings from source sizes, not measured.
From scratch: A JS budget per route enforced in CI: 30 to 60 KB over the shell for an ordinary screen, 120 KB for the case and the attendance, with tabs' panels and dialogs loaded when first shown (a tab keeps its state once mounted).

### frontend-weight-9 · One 600 KB stylesheet of template overrides ships to every page, much of it for components never rendered
(waste · impact medium · effort small · removal candidate: yes · corrected)
global.css imports 47 override files (7,192 lines, 178 KB source) into the one stylesheet every route loads. The dev-compiled sheet is 607 KB unminified (about 48 KB gzip), of which roughly 335 KB is MUI and plugin override rules and the rest Tailwind utilities and base (estimate, split by selector). About 1,190 lines (16%) style components with no live JSX use (Rating, Fab, BottomNavigation, ImageList, Stepper, TreeView, date pickers, Slider, most of pagination.css, and the vidstack and dropzone files). The 1,859-line button.css carries a variant-by-colour matrix (secondary, info, success, warning, accent) while Button is used with grey (702), inherit (135), primary (51), error (19), text-primary (16) and text-secondary (1).
From scratch: Component styles live with about 35 project components as Tailwind classes; the build emits only utilities in use: about 15 KB gzip of CSS for the site and 25 KB for the app.

### frontend-weight-10 · Dead dependencies and dead files
(waste · impact low · effort small · removal candidate: yes · corrected)
Six dependencies have no live import: @vidstack/react, react-dropzone, zod, @mui/x-tree-view (one type alias, theme/mui-extend.ts:321-323), @mui/x-date-pickers and dayjs (only in files nothing imports). 9 of 11 files in components/data-grid, hooks/use-chart-palette.ts, hooks/use-chart-tooltip-data.ts and components/product/picker-locale.ts have no live importer. components/charts is dead at runtime, but lib/chart-helper.ts:5, which is live, imports the type IDataset from custom-chart-tooltip-content.tsx, so that type must move before the folder goes. scripts/check-mui-classes.mjs lists the date-pickers and tree-view packages and their CSS files should go with them.
From scratch: A dependency enters package.json with its first import and a lint (knip or depcheck) in CI fails on an unused one; native date inputs, which 37 files already use.

### frontend-weight-11 · Libraries kept for one use each
(waste · impact low · effort small · removal candidate: yes · confirmed)
@mui/x-charts is live through one component (SparkLineChart) on two screens; @mui/lab (a beta) through one timeline file; react-use through one hook in the root provider; tw-screens through one hook that pulls tailwind.config.ts into the root bundle; gsap through one on-demand parallax; formik and yup in 9 files beside 127 server-action files that use plain forms.
From scratch: Charts are server-rendered SVG; the timeline is list markup; a 15-line storage hook and a matchMedia hook; one form approach (server actions with useActionState and the validators of @flyee/fields).

### frontend-weight-12 · The passenger's link page is as heavy as the app
(performance · impact medium · effort medium · removal candidate: no · corrected)
/c/[token], opened by a passenger on a phone, loads the shared root (MUI, Emotion, notistack, tw-screens with tailwind.config.ts) plus a client graph of 99 files of its own (16,464 lines, 110 to 125 KB gzip of source as an upper bound before tree-shaking), including firm-side modules such as the citation reader, reached through shared modules that mix constants with heavy logic. The root layout also inlines the full message catalog in every page's HTML: about 1 MB uncompressed, about 250 KB gzip, so the HTML is roughly 270 KB compressed and over 1 MB for the phone to parse. The 350 to 400 KB gzip JS total is an estimate that needs a production build to check.
From scratch: Its own root layout and budget (150 KB JS): server-rendered sections, islands for upload, signature and answers, strings rendered on the server, nothing imported from firm-side modules.

### frontend-weight-13 · Icon residue: 330 Nexture files no import can reach
(waste · impact low · effort small · removal candidate: yes · confirmed)
A tsconfig alias points @/icons/nexture/* at icons/phosphor/*, where 330 files are Phosphor adapters and 101 are stubs re-exporting the Nexture original. The other 330 files of icons/nexture (about 1.2 MB of SVG source) cannot be reached by any import and are residue of the template; the 101 live fallbacks make two icon families appear side by side.
From scratch: One icon family (Phosphor), imported directly per icon in server components; no alias, no stub generator, no second set.

### frontend-weight-14 · Nothing measures what ships: no bundle budget, and the build config describes another product
(quality · impact medium · effort small · removal candidate: no · corrected)
ci:verify and CI run the build but no step reads route sizes and no bundle tooling exists, so the shell's weight is unmeasured (the 650 to 750 KB gzip figure is an unverified estimate: no production build is on disk). next.config.mjs:16 still justifies single-worker builds with 'MUI X Premium', a template comment for a package the project forbids; the skipped type check has its own valid reason (CI runs it). It sets no optimizePackageImports: Next's default already covers @mui/material, leaving @mui/x-data-grid (28 files), @mui/x-charts (8), @mui/x-date-pickers (4) and @phosphor-icons/react/dist/ssr (330 adapters, sideEffects false, so the gain is mostly build time and memory, not shipped bytes).
From scratch: The build's per-route First Load JS is compared with a budget file in CI (public 115 KB, token link 150, shell 170, screen +60, heavy screen +120) and a change that passes it fails the check.


## code-organization · How the TypeScript is organized

**Summary.** The TypeScript is not full of dead code: 0 of 610 lib files lack an importer and under 1% of lib's 4,951 exports are dead. It is live code written two to four times. Four design causes, none due to the small host: (1) 1,084 of 2,057 database functions answer untyped jsonb and no generated type exists, so each shape is re-declared by hand (889 functions over `unknown`, 475 local coercion helpers, 237 unchecked casts); (2) rules live in SQL and in TypeScript at once (who has a case: 1,073 TS lines and 546 SQL lines held together by a 389-line test); (3) no data-access layer: 421 files call the database, and lists finish their rows with extra round trips; (4) no shared scaffold for 625 server actions (20,951 lines) or for forms. The Drizzle mirror (8,455 lines) is unused and covers 141 of 313 tables. Read plumbing plus action scaffold is about 11% of the app's TypeScript (estimate); starting over with generated types, one place per rule and vertical slices, the same product is about 30% smaller in TypeScript and about 45% in SQL (estimates). Adapters, packages/rules and the single doors (runFirmTask, getVault) should stay as they are.

**The auditor's from-scratch design.** Vertical slices, in the app and in the database. `src/domains/<name>/` with queries.ts (every read), commands.ts (every write), views/ and work/ (AI and vendor orchestration); lint allows the database client only in those two files and cross-domain imports only through index.ts. Domains: firm, people, cases, documents, pieces, filing, client-link, conversations, publications, deadlines, hearings, tasks, finance, marketing, site, admin; the passenger module is one more slice behind a typed registry contract, its SQL in its own schema. Types are generated: read functions return declared row types or views (jsonb only for real documents), codegen from the embedded database CI already starts writes database.types.ts, one camelize at the boundary, a schema library only for jsonb, AI output and webhooks. One rule in one place: deciding rules stay pure in packages/rules, run in the backend and are written to indexed columns that lists read; the database keeps isolation, constraints, audit and claims. Generated too: enum unions and guards, label lookups by key convention, grants by function kind. Conventions: one action(schema, handler) wrapper, one useAction hook, server components for display, SQL functions as one repeatable file each, per-domain message and registry files. Kept as built: the adapters with fakes and contract tests, packages/rules, runFirmTask, getVault, handleDelivery, getMemberContext, sweeps declared beside their code. Estimate for the same product: about 30% fewer TypeScript lines and 45% fewer SQL lines.

**Numbers.**
- Live database functions returning jsonb: 1,084 of 2,057
- TypeScript functions taking an `unknown` parameter (non-test, apps/web/src): 889
- Local one-line coercion helpers; of them named `text`: 475; 89 (at least four meanings)
- `as Record<string, unknown>` casts / files: 473 / 207
- Unchecked `data as X` casts: 237
- Files that call .rpc( or .from( directly: 421
- Server action files / exported actions / lines: 127 / 625 / 20,951
- case standing rule: TypeScript / SQL / comparison test: 1,073 / 546 (3,146 over 6 redefinitions) / 389 lines
- Drizzle mirror: tables declared vs live; importers: 141 vs 313; 0
- Tasks feature end to end (SQL + TS + tests): about 7,300 lines for 5 tasks and 2 POPs in production
- Hearings feature (SQL + lib + adapter + components, tests apart): about 11,500 lines; 0 rows in hearings
- Plumbing share of a feature's TypeScript (estimate): 21% (tasks) to 35% (hearings lib); about 11% of all app TypeScript
- lib files with no importer: 0 of 610 (2 are build entries)
- lib exports: total / named nowhere else / only in tests / certainly dead: 4,951 / 818 (16.5%) / 255 (5.2%) / 21 (0.4%)
- Unreferenced components: 28 files, 1,811 lines
- Core files importing the passenger module beyond the two registry files: 10; 95 core lib files name its concepts
- lib/cases lines about the case itself: 4,779 of 25,023
- Commits touching pt-BR.json: 238 of 369 (64%)
- Function definitions in migrations vs distinct names: 2,706 vs 2,051 (655 superseded copies; case_pulse 13 times)
- Estimated size starting over (TypeScript, tests apart): about 255 to 270 thousand lines against 377 thousand today

**Open questions.**
- Request path: casos/[id]/load-case.ts makes 50 database calls (21 rpc + 29 from) for one screen, and lists finish their rows with extra RPCs (firm_team, firm_hearings_unwarned). How many of these can be merged is the request-path auditor's.
- Browser bundle: 517 "use client" files hold 146,107 lines and every view of the logged area is a client component. Not measured here.
- Migrations: 384 functions are redefined at least once (655 superseded copies; discard_file 18 times, case_pulse 13, firm_today 12). Whether to squash into a baseline with repeatable function files is the migrations auditor's.
- Residue: the lib root holds about 4,250 lines of the previous product's billing, launch, Meta CAPI, GA4 and newsletter code, and app/(dashboard)/admin is 17,838 lines. Which of it ONE still needs was not judged here.
- Security: 157 createServiceClient() call sites in app code. Whether each is fenced by the firm was not checked.
- Is the `postgres` dependency of packages/db still needed by the database scripts once the Drizzle mirror goes? Not verified.
- src/theme/mui-extend.ts (325 lines) has no importer by text. It may be a type augmentation picked up by tsconfig. Not verified.
- The test chat: CLAUDE.md says it is offered no longer, yet lib/test-chat (1,094 lines) and app/t/[token] (1,416) are all present and imported by lib/whatsapp and components/cases. Whether M7's attendant test phone reuses them is the owner's call.
- packages/presence is 5,386 lines used by two files for a feature with one site in production. It is well built. Whether its scope (41 checks, 16 crawlers) is what the owner wants to maintain is a product question.
- Do docs/HISTORICO.md (897 kB) and apps/web/ARCHITECTURE.md (339 kB), edited by 43% and 38% of commits, still get read whole by any session, or only searched?
- The 132 empty tables map to whole features in TypeScript (hearings about 11,500 lines with 0 rows, most of finance). This is the owner's plan, not waste. Whether features should ship behind real demand is a planning question.

### code-organization-1 · Untyped jsonb boundary: every shape re-declared by hand
(architecture · impact high · effort large · removal candidate: no · confirmed)
The database answers most reads as untyped jsonb and the supabase client has no generated Database type, so each feature writes a snake_case type, a camelCase type and a mapper for the same shape, or casts and trusts. A key renamed in SQL compiles and shows as an empty field. zod is installed and imported by no file.
From scratch: Read functions return declared row types or views; codegen from the embedded database CI already starts writes database.types.ts; one camelize at the boundary; a schema library only for true jsonb documents, AI output and webhooks.

### code-organization-2 · The case-standing rule exists in TypeScript and in PL/pgSQL
(architecture · impact high · effort large · removal candidate: no · corrected)
Who has a case is decided by caseNow() in TypeScript (1,073 lines, which also builds the case screen's lines) and again by case_standing in SQL (546 lines, 29.8 kB, longest live function); a roundtrip test compares holder and step case by case. Each rule change is made twice; the SQL copy exists whole in six migrations (five rewrites, 3,146 lines). firm_case_stock, which runs it over every open case, is the heaviest read per call on /casos (mean 1,222 ms) and second on the home after firm_one_work (1,654 ms).
From scratch: One implementation in packages/rules, run in the backend after each event of a case and written to indexed columns (holder, reason, step, since). Lists read columns; no rule in SQL, no comparison test.

### code-organization-3 · No data-access layer: 421 files call the database, joins finished over HTTP
(performance · impact high · effort large · removal candidate: no · confirmed)
Reads and writes are spread over lib/*/facts.ts, *-read.ts, page.tsx, load-*.ts, *-state.ts and 127 action files. With no single place per domain, a list completes its own rows with further RPCs (names through firm_team, flags through a second function), each a São Paulo to Virginia round trip.
From scratch: Per domain, one queries.ts and one commands.ts are the only files allowed to touch the client (lint rule). One query per screen section, names joined in SQL, so a list is one round trip.

### code-organization-4 · 625 server actions repeat the same scaffold by hand
(waste · impact medium · effort medium · removal candidate: no · corrected)
The 127 server-action files (625 exported actions, 20,951 lines) share no wrapper: most repeat by hand a getMemberContext() call and null check (91 files, 360 calls), a local UUID regex (70 files), the mapping of the database's {ok, code} answer (10 local mappers, 89 *Result types), the support-visit refusal (50 files, 83 mentions) and revalidatePath (80 files, 210 calls). An action body averages about 24 lines (median 18), much of it field checks a wrapper alone would not remove; the saving is not measured.
From scratch: One action(schema, handler) wrapper: session, firm, support fence, validation, result envelope, revalidation. An action is its schema and one database call.

### code-organization-5 · Input validated twice, and the two copies already disagree
(quality · impact medium · effort small · removal candidate: no · corrected)
A task's limits are written in four places that disagree: the form (title input maxLength 160, notes unlimited), the server action (silently cuts the title at 400 and notes at 5,000, a truncation, not a check), save_task (refuses a title outside 2..160 and notes over 4,000) and the table's checks (same as save_task). The title mismatch is unreachable from the screen; the notes one is real: a note of 4,001 to 5,000 characters typed in the panel passes the action and is refused by SQL with invalid_data.
From scratch: Limits declared once (a schema the action and the form share, generated from column constraints); the database keeps constraints, not a second parser of a jsonb bag.

### code-organization-6 · The Drizzle mirror is unused and stale
(waste · impact low · effort small · removal candidate: yes · corrected)
packages/db/src/schema (schema.ts 5,716 + relations.ts 2,737 lines) is imported by no application code; its only readers are packages/db/drizzle.config.ts (the package's own `drizzle-kit studio` script) and the generator scripts/db-embedded/pull-schema.mjs. It holds 141 of 313 live tables and was last regenerated on 2026-11-03. createDb has no caller, so 'ORM: Drizzle' describes nothing that runs: the app goes through supabase-js, and the only direct Postgres connection is packages/backup with postgres.js. The tracked drizzle.pull.tmp.config.js holds only the embedded test database's local address, no secret.
From scratch: No hand-kept or half-kept mirror: one generated types file, rebuilt in CI from the migrations and failing the build when it is out of date.

### code-organization-7 · Enum lists and their labels are written in up to six places
(quality · impact medium · effort medium · removal candidate: no · corrected)
A closed list (the kinds of a hearing) is written in six kinds of places: the table check, a second check in the save function, an AI output schema, three SQL label maps (0038, 0342, 0343, whose words already differ), a TypeScript const with its guard and label table, and the catalog. No single source generates them; what links them is drift tests (hearings.test.ts compares the TypeScript list with the check constraint of migration 0037 and with the catalog; 22 test files read migrations this way), which do not cover the save function's check, the AI schema or the SQL label maps, and read a fixed migration file.
From scratch: Lists as Postgres enums or lookup tables, generated into TypeScript unions and guards; labels by key convention (`hearing-kind-${kind}`) checked by the existing catalog script.

### code-organization-8 · lib/cases is seven domains under one name
(architecture · impact medium · effort large · removal candidate: no · corrected)
lib/cases (100 non-test files, about 24,900 lines) holds at least seven domains under one name: drafts and pieces 2,960 plus the dossier 1,108; filing 3,335; the client's account, interview and statements about 2,900; document reading about 1,900; the client's link 1,864; outcomes and fees about 1,570. The case itself (list, journey, standing, pulse, now) is 4,779 lines, 19%, or roughly 28% to 37% once the unbucketed advance*, actions.ts and rules* files (about 4,600 lines) are counted. It imports 25 other lib modules and 19 import it; cases.ts (37 commits), now.ts (31) and advance-work.ts (25) are among the ten most edited source files.
From scratch: Domains documents, pieces, filing, client-link, intake and outcomes beside a small cases domain; each imported only through its index, enforced by lint.

### code-organization-9 · The module boundary holds for routes, not for the library
(architecture · impact medium · effort large · removal candidate: no · confirmed)
The registry says only two core files import a module. Ten more do, and 95 core lib files name the passenger module's concepts. The owner's rule of general management first is being retrofitted over a core born as the passenger product.
From scratch: The module is a slice with a typed contract (case kinds, cards, sweeps, conversation steps) and its SQL in its own schema; a lint rule forbids any other import.

### code-organization-10 · Giant files concentrate unrelated work
(quality · impact medium · effort medium · removal candidate: no · corrected)
The conversation agent is one 2,862-line module of 60 functions with a 300-line dispatcher (takeTurn), covering interview, documents, meetings, referral, recruiting and the passenger intake. The case screen is 73 files and 23,925 lines (26,274 with its tests), with a 944-line dialog component holding 13 useState (27 occurrences in its file) and a loader file with 50 database call sites (21 rpc, 29 from), most run in parallel groups. 47 view files of the logged area pass 600 lines.
From scratch: The agent as a table of steps, one file per step with the same signature, each owned by its domain. A screen as sections that each load their own data and stream.

### code-organization-11 · Views hand-roll pending, error and notice state
(quality · impact medium · effort medium · removal candidate: no · corrected)
The convention on paper is Formik and Yup; in practice 9 files use them (4 auth pages, 2 public forms, 3 in the app) and the other forms keep state by hand: about 1,990 useState calls, about 230 local pending flags and 220 to 265 local error states in the logged area and components. Shared pieces exist but cover part of it: the case screen's action runner (useCaseAction, 17 files), ConfirmActionDialog (61 files), OutcomeDialog (17) and the unsaved guard (18). The 146 thousand lines are the source of the 515 client files, split per route, not what one page ships.
From scratch: One useAction hook (pending, error by code, notice, refresh) and one form primitive bound to the action's schema; server components wherever a section only shows data.

### code-organization-12 · Single-file registries are edited by most commits
(risk · impact low · effort medium · removal candidate: no · corrected)
Five global files are touched by 38% to 64% of the 370 commits: pt-BR.json 238 (1.08 MB, 13,045 product keys), AGENTS.md 172 (a generated mirror of CLAUDE.md and .claude/rules, not edited by hand), docs/HISTORICO.md 160, apps/web/ARCHITECTURE.md 142, CLAUDE.md 140. Four more are touched by 10% to 18%: tests/0003_two_firms_isolation.test.sql 65, components/product/catalog.json 55, lib/jobs/registry.test.ts 39, casos/[id]/case-types.ts 36. With several sessions in one work tree these are the likeliest places for concurrent edits to meet; git history is linear (no merge commits), so collisions themselves are not verifiable from the repository.
From scratch: One message file, one sweep list and one isolation test per domain, merged at build time; the build log as one file per slice.

### code-organization-13 · packages/atendimento is not a package; packages/jobs is an empty runner
(waste · impact low · effort small · removal candidate: yes · corrected)
packages/atendimento is not a package (no package.json, no importer): it is the installed whatsapp-support kit. Its app templates (modelos/next and modelos/react, 17 files, 2,149 lines) and the kit's bot (base/bot, 23 files, never started: compose.one.yml puts it in an unused profile) serve nothing in ONE and can go. Its deploy files (implantacao, modelos/implantacao, gerado) are the infrastructure-as-code of the live Chatwoot and OpenWA stack on the VPS and escolhas.json is read by a vitest test: move them out of packages/ (for example to an infra folder), do not delete them; Chatwoot's part leaves only when the M7 retirement completes, OpenWA's stays. packages/jobs is an Inngest client with no function (20 lines), imported in production by one route that serves functions: []; removing it also removes the inngest dependency, the deploy's sync step (deploy.yml:128), the middleware exemption, a stale dependency in packages/backup/package.json and 30 test files' mocks of an export (sendEvent) that no longer exists. Only packages/jobs adds a dependency and a deploy step; the kit adds neither.
From scratch: Server deployment kits live under infra/, outside the workspace. No job runner client at all: the clock is the only scheduler.

### code-organization-14 · Dead code is small: deleting it will not shrink the app
(waste · impact low · effort small · removal candidate: yes · corrected)
A textual scan of every import finds in lib no file without an importer besides the two build entries of clock/build.mjs:77,90, plus one 27-line file imported only by its test (lib/whatsapp-link.ts); one dead file in app (admin/billing/components/offer-preview.tsx); 28 components with no importer (1,811 lines: 12 marketing archetypes, 9 data-grid cells, 4 product, 2 consent trackers, 1 chart tooltip), 32 files and 2,094 lines once files reachable only from dead ones are counted; and 333 of 883 icon files (23,868 lines), 330 of them the template's original nexture icons that the tsconfig alias replaced with Phosphor adapters. Of lib's 4,951 exports, 818 are named in no other file, 255 only in tests and 21 (0.4%) appear once, so are certainly dead: a lower bound, since the scan matches by name. None of these files is bundled, so deleting them shrinks the repository, not the app; the unused marketing archetypes and some product components are entries of the components' catalog.json that the harness hooks read, so removing them means editing the catalogs too.
From scratch: An unused-export check in CI (a textual one like this is enough) and icons imported one by one from the library, never vendored as 883 files.


## residue · Garbage and leftovers

**Summary.** About 46,000 lines in the repository serve nothing today and are safe to delete: 686 of 884 icon files (32,127 lines), a Drizzle mirror nobody imports (8,455 lines, 141 of 313 tables), 34 unreachable components, six dependencies with no import, the Inngest shell and nine documents of the previous product. Deleting them will not relieve the database: the residue I could isolate (Chatwoot, file copies, old test chat, newsletter, leads) cost 768 s of 70,268 s of database time, 1.1%. The database has almost no dead objects: each of the 313 tables has a writer, and a call graph leaves 24 of 2,053 functions unreached (the facts' list of 280 is not usable: it misses wrappers and nested calls). What weighs is breadth built ahead of use: 132 empty tables, sweeps polling features no firm uses (passenger module 3.2% of database time), and an inherited commercial stack (billing ladder, coupons, attribution, blog, help, newsletter) whose entitlement merge alone takes 3.0%. Chatwoot is the one scheduled removal that frees a running server (earliest 2027-01-02). Nothing temporary has an owner or a date a check can read.

**The auditor's from-scratch design.** Start from an empty repository and take only what is worth taking from the old product: the auth clients, the audit trail, the design tokens, the adapter pattern and the e-mail shell. Coupons, currency, attribution, blog, help, newsletter, announcements, paid add-ons and the one-time access ladder would not exist: about 16,000 lines, 25 tables and 60 functions by my estimate from the sizes measured. Billing is one subscriptions table the operator edits and an Asaas webhook, with the firm's limits kept as one row per firm. One icon source (Phosphor by name, a registry of the 42 names that are data): about 4,900 lines in place of 37,069. No ORM mirror: types generated from the database. One job mechanism and one way to run the database in tests. Test tools in a schema of their own, fakes loaded only outside production.

Rules that keep residue out: (1) a register file of everything temporary, with owner, ending condition, a date to look again and the paths and database objects that leave with it, enforced by harness:check; (2) a decision that retires something carries its removal in the same commit; (3) three more checks in ci:verify beside the three that work today: unreachable files and unused dependencies, database functions and tables with no caller, the example environment file against the code; (4) a sweep registers only for a feature some firm turned on; (5) a table arrives with its screen and a firm that asked for it; (6) vendored code is pinned and listed, never tracked whole.

**Numbers.**
- Lines that serve nothing today (safe to delete): about 45,900 (TypeScript about 42,800, 9.4% of 457,090)
- Icon files unused: 686 of 884 (32,127 of 37,069 lines)
- Database time spent on isolable residue: 768 s of 70,268 s (1.1%)
- Functions unreached by any caller: 24 of 2,053 names (22 kB of 3.1 MB)
- Candidates in the facts file that are in fact called: at least 256 of 280
- Tables no code path writes: 0 of 313 (132 hold no row)
- Empty tables' footprint: 9.1 MB, 373 indexes, 1,547 columns
- org_entitlements cost: 18,707 calls, 112 ms mean, 2,098 s (3.0% of database time)
- Passenger-module calls over empty tables: 53,542 calls, 2,226 s (3.2% of database time)
- Chatwoot footprint in the repository: about 12,220 lines, 6 tables (7 rows), 29 functions
- Inherited billing surface: about 10,400 lines, 43 functions (64 kB), 12 tables (9 empty)
- Third-party dependencies of apps/web with no import: 6 of 31
- Lockfile packages tied to Inngest: up to 96 of 1,236 (80 @opentelemetry, 16 inngest-related)
- Unreachable non-icon source files: 34 files, about 2,190 lines
- Marketing archetypes with no importer: 12 of 44 (product catalog 2 of 59)
- Drizzle mirror coverage: 141 of 313 tables, 8,455 lines, 0 importers
- Test tools in the live database: 35 functions, 63.9 kB; is_test named 367 times in migrations
- Documents of the previous product: 9 files, about 2,500 lines

**Open questions.**
- Which auth e-mail templates does the hosted Supabase project use? supabase/config.toml and its three templates say FlyeeClub; if the dashboard holds the same text, sign-up e-mails carry the wrong name. Not verified (no connection allowed).
- How much memory does the Chatwoot stack (Rails, Sidekiq, its Postgres and Redis) hold on the shared VPS? That is the saving of its retirement. For the infrastructure auditor.
- firm-files-copy duplicates every file into a second bucket of the same Supabase project (57 objects, 16.7 MB): it does not protect against losing the project. Is that the protection the owner wants? For the infrastructure auditor.
- The backups bucket holds 7,045 objects for 30 recorded runs, and the daily backup sweep (254 s) preceded the nine-hour stall. Retention and where the backup goes are the infrastructure auditor's.
- icon-registry.tsx imports all 431 icons into the dashboard menu's client components to resolve 42 names. For the bundle auditor.
- 132 empty tables and 2,053 functions weigh on PostgREST's schema cache (77.8 s to load) and on each connection's catalog cache (8.3 MB). For the schema and functions auditors.
- Should the 12 unused marketing archetypes be deleted or kept as the library the marketing-page skill offers? The official site waits on the owner's identity.
- The unreached-function graph counts any quoted lowercase string in TypeScript as a root, so it can miss an orphan whose name equals a column or key. The true number is 24 or a little more.
- Do the seven environment switches for stand-ins all refuse in production? CLAUDE.md says so for three; I did not read each guard. For the security auditor.
- The harness itself is heavy for every agent session (AGENTS.md 98 kB, docs/HISTORICO.md 919 kB, apps/web/ARCHITECTURE.md 347 kB, the ui-ux-pro-max skill 1.9 MB). Outside infrastructure cost, but it slows the work that builds ONE.

### residue-1 · Garbage is not what loads the database: 1.1% of its time
(performance · impact high · effort small · removal candidate: no · confirmed)
The removable residue costs almost no database time. Chatwoot, the file copies, the old test chat, newsletter and leads together took 768 s of the 70,268 s PostgREST executed since 2026-10-21. Deleting dead code saves lines, dependencies and one server, not database load: the load is in live features.
From scratch: Treat cleanup and database relief as two separate jobs. Cleanup is one to two days and is about maintenance cost; relief comes from the hot reads and the sweeps, which other dimensions cover.

### residue-2 · Inherited billing ladder: 10,400 lines, and 3.0% of database time in one merge
(architecture · impact medium · effort large · removal candidate: no · corrected)
ONE's Asaas billing still carries the previous product's ladder (one-time grants, instalments, guarantee, a one-value currency layer with ?moeda= in the middleware; about 10,400 lines, 12 tables with 9 empty); coupons and the add-on are ONE's own by CLAUDE.md and 0202. org_entitlements took 2,098 s (3.0%) because it is called on every server render (lib/member/context.ts:109) and again by the menu's client hook (hooks/use-entitlements.ts:26), 112 ms each: trimming the empty grant and add-on branches would not recover that time; reading it once per session or with the membership would.
From scratch: One subscriptions table the operator edits, plans as data, an Asaas webhook, and the firm's limits stored as one row per firm that changes only when the subscription does. No grants, add-ons, coupons or currency layer until a sale needs one.

### residue-3 · Sweeps poll features no firm uses: the passenger module alone is 3.2% of database time
(performance · impact medium · effort medium · removal candidate: no · confirmed)
The clock runs claim functions every beat for features whose tables hold no row. The passenger module's working tables are empty and flight_alerts.released is false, yet its sweeps ran tens of thousands of times.
From scratch: A sweep registers only for a feature some firm has turned on: once per beat the registry asks the database which features have work and skips the rest.

### residue-4 · The database has almost no dead objects: 24 of 2,053 functions, 0 unwritten tables
(quality · impact medium · effort small · removal candidate: yes · corrected)
The list of 280 is wrong as a removal list: 144 are called through wrappers in non-test TS. About 25 of 2,053 functions are unreached (23.6 kB): the auditor's list without rls_auto_enable (the platform's event-trigger function), plus case_draft_blocker and revoke_document; seed_test_trips and deadline_needs_review are still used by roundtrip tests. One table has no live writer: notice_optins (0 rows, superseded by 0088). Of the 132 empty tables (9.1 MB, 373 indexes, 1,547 columns) most are features no firm uses yet, but not all: entitlement_grants, modules, subscription_modules, coupons and notice_optins are leftovers.
From scratch: A table arrives with the screen that fills it and a firm that asked for it. A check in CI lists functions unreached from code, triggers and policies, so an orphan is seen the day it is made.

### residue-5 · Chatwoot: scheduled to leave, about 12,200 lines and a server stack
(cost · impact medium · effort medium · removal candidate: yes · corrected)
Chatwoot is scheduled to leave (owner, 2026-12-03; one firm has an account), but it is not cleanly fenced. Of about 12,200 lines, the sync/panel code, packages/chatwoot and the kit's bot and Next/React templates (never run in ONE) can go. What stays and must be renamed or moved first: chatwoot_rooms and chatwoot_room_members (ONE's own team rooms of 0329 reference them; 4 of the 7 rows), lib/chatwoot/room-actions.ts, and in packages/atendimento the OpenWA stack (owner's choice of 2026-11-11) and the edge Caddy file. 15 files outside its folders name it. Server memory: not verified.
From scratch: The team's screen is ONE's own from the start. A vendored kit enters as a pinned version and a list of the files used, never tracked whole.

### residue-6 · 686 of 884 icon files are unused, and the registry imports all 431
(waste · impact medium · effort small · removal candidate: yes · confirmed)
Two complete icon sets live side by side. The alias points at icons/phosphor; of icons/nexture's 431 SVG files only 15 are reached through a stub that is itself used. At most 164 of 431 icons are used. icon-registry.tsx still imports all 431 to resolve 42 names used as data.
From scratch: One icon source: Phosphor imported by name where it is drawn, and a registry holding only the names that are data (42 today).

### residue-7 · The growth funnel of the previous product: 13 empty tables and four consoles
(waste · impact low · effort medium · removal candidate: yes · corrected)
Blog, announcements, newsletter and campaign attribution were kept from the copied product without the plan naming them: 9 empty tables, three consoles (blog 840 lines, announcements 491, newsletter inside leads) and two sweeps (leadSweeps, newsletterSweeps), costing little database time (announcement banner: 2 reads per shell mount, about 6 s in all). They are removal or defer candidates. The waitlist (leads, lead_submissions, /espera, the leads console) and the help centre are in the owner-approved plan and are the site's live stage: empty, but not residue.
From scratch: The public site is static pages and a contact form until the product is sold self-serve. Blog, help, newsletter and attribution arrive when someone will write or read them.

### residue-8 · Test tools live inside the production schema and routes
(risk · impact medium · effort large · removal candidate: yes · corrected)
Only the old test chat is a removal candidate: 12 functions (20.3 kB), test_chats (1 row), app/t/[token]/test-chat.tsx (597 lines), test-chat-card.tsx and most of lib/test-chat. Its removal first needs the 5 roundtrip test files that open conversations through start_test_chat rewritten, and the test firm's tools, staging.ts and isTestChatPhone moved out of lib/test-chat. The test firm and test court (about 20 functions, 38 kB, owner's decision of 2026-11-11) and the vendor fakes (16 files, about 2,900 lines, 7 switches, CLAUDE.md rule 3, used by previews) stay by design and cost nothing measurable at run time.
From scratch: A schema `test` for test tools, granted to the service role alone; one mark on the firm instead of a mark on each row; fakes loaded by a dynamic import that refuses in production.

### residue-9 · The Drizzle mirror is dead: 8,455 lines, stale since 2026-11-03
(waste · impact low · effort small · removal candidate: yes · corrected)
The Drizzle mirror is dead: packages/db/src (schema.ts 5,716 lines, 141 of 313 tables; relations.ts 2,738; createDb) has no importer, and was last regenerated on 2026-11-03. The app reaches the database through supabase-js, except the logical backup (@flyee/backup, postgres.js directly). Removable: packages/db/src, drizzle-orm and drizzle-kit, drizzle.config.ts, the tracked drizzle.pull.tmp.config.js, scripts/db-embedded/pull-schema.mjs with db:schema:pull, and the 'ORM: Drizzle' lines of CLAUDE.md. The package itself stays: it holds the migrations and the pgTAP suite.
From scratch: No ORM mirror. Types generated from the database into one file, and a check that fails when it is stale.

### residue-10 · Inngest is an empty shell that still deploys, with a public route
(waste · impact low · effort small · removal candidate: yes · corrected)
Since 2026-11-14 Inngest holds no function of ONE, yet packages/jobs (20 lines), the public route /api/inngest (functions: []), a deploy step and INNGEST_SIGNING_KEY remain, and 30 test files mock a sendEvent that no longer exists. By the lockfile, inngest@3.54.2 alone brings about 157 of 1,267 installed packages (an estimate from walking package-lock.json), 82 of them @opentelemetry. The runtime cost is near zero (only that route loads it); the gain is install size and surface. Remove after confirming at Inngest that the app is synced empty or archived, a step of the owner's account.
From scratch: One job mechanism from the first day: the clock on the server and the work done right after a person's answer.

### residue-11 · Six dependencies with no import, and 522 lines of their CSS still ship
(waste · impact low · effort small · removal candidate: yes · confirmed)
@vidstack/react, react-dropzone and zod have no import anywhere. @mui/x-date-pickers and dayjs are imported only by unreachable files, @mui/x-tree-view only by a type augmentation. The global stylesheet still imports the styles of four of them.
From scratch: A check in CI that fails on a dependency no file imports, beside the three checks that already guard messages, database names and MUI classes.

### residue-12 · 34 unreachable source files, 12 of the 44 marketing archetypes among them
(waste · impact low · effort small · removal candidate: yes · corrected)
34 non-icon source files are unreachable from the App Router's entry points, about 2,130 lines: 15 marketing components (all 15 are entries of the 44 in components/marketing/catalog.json; 12 have no importer at all, 3 are imported only by the other dead ones), 9 template data-grid cells, 4 product components (2 of 59 product catalog entries: StepCelebrationDialog and ArtThumb, the latter test-only) and 6 others. They are not bundled, so the cost is typecheck, lint and reading, not runtime. The marketing ones are the documented kit for the official site that waits on the owner: removing them also means editing catalog.json, the README, .claude/rules/marketing.md and the marketing hooks; ARCHITECTURE.md:20 must stop naming gate-notice.
From scratch: A component enters the shared library with its first use; a check lists files unreachable from the entry points.

### residue-13 · Documents and config of the previous product still steer sessions
(quality · impact low · effort small · removal candidate: yes · corrected)
Seven docs of flyee.club or MedChina (2,036 lines), ONE's live docs/DEPLOY.md (18 lines still naming flyee.club and its domain) and packages/billing/README.md (Stripe, flyee.club) remain; root CLAUDE.md calls the docs historical, yet BILLING.md is cited by 10 code files and the marketing hook points sessions at docs/SEO.md (two languages). .vercelignore excludes the absent (dashboard)/ui; apps/web/.env.example declares STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and INNGEST_EVENT_KEY that nothing reads; supabase/config.toml:43,47,51 and the three auth templates say FlyeeClub (whether the hosted project uses them: not verified); two files of apps/web/.next-verify are tracked.
From scratch: One living document per subject, history left to git, and a check that the example environment file and the code agree.

### residue-14 · Nothing temporary has an owner, a condition or a date a check can read
(risk · impact medium · effort small · removal candidate: no · corrected)
Most temporary things (the Inngest sync, the retired test chat kept for the one still on, the Stripe keys meant to leave with M3, the showcase's ignore rule) are recorded only as sentences in CLAUDE.md, a comment or .env.example, and no check fails when one outlives its reason. The exception is Chatwoot: its side-by-side period is data the code reads (whatsapp.old_panel, old_panel_leaves_from, chatwoot_retirements, 0375), though the removal of its code and server is still only a sentence (plan round 10). CLAUDE.md names the pre-ONE stash as stash@{0}; it is stash@{1}. Five local branches of earlier stages remain.
From scratch: A register file of everything temporary: owner, ending condition, date to look again, and the paths and database objects that leave with it. harness:check fails when a date passes with no decision.


## migrations-and-tests · Migrations, tests and the cost of verifying a change

**Summary.** A quarter of the migrations is dead text: 655 of 2,706 function definitions are superseded (49,314 of 190,269 lines, measured on every file), because a three-line change is written as a new copy of the whole function. That pattern already dropped a branch in production (0380, repaired by 0382). The tests themselves are good: pgTAP asserts rules, not structure (2 structural assertions of 5,553). Their organisation is the cost: one file per migration, no shared fixture, hot files edited in 65 commits, a strictly serial runner, and four harnesses for one rule because every vocabulary lives in SQL and in TypeScript. Whole verification takes an hour under load (reported), so sessions verify parts. Cheap fixes exist: ESLint builds the full type program with no typed rule, CI migrates from zero twice, 215 pure tests run under jsdom, a hook injects 55 KB per screen edit. Nothing was run: per-step times are not measured. From scratch: one file per function applied as a repeatable object, generated types, a squashed baseline before the São Paulo project is created, and an 8-minute CI.

**The auditor's from-scratch design.** Schema as code, by domain: packages/db/schema/<domain>/{tables,policies,triggers}.sql and functions/<name>.sql, one function per file. Functions, policies, grants, triggers and views are repeatable objects, applied again when their hash changes, in the deploy's one transaction. Versioned migrations exist only for tables, columns, indexes and data moves; they are generated by a diff between the tree and the last state on two embedded databases, carry a checksum in the ledger and set lock_timeout. Types are generated from the schema, so a wrong name is a compile error and each vocabulary is declared once. The deploy applies migrations to staging, then production, then promotes the app; no test touches production. Tests, each rule once: pure rules on node (1 min); database rules in pgTAP by domain with a shared two-firm fixture, in 4 workers on copies of a cached migrated template (3 min); catalog invariants; seam tests only where a worker exists; five signed-in journeys on real PostgREST (3 min). Targets: 8 minutes of CI, under 2 locally for what a change touches, under 10 seconds per commit. Cutover: dump the chain's result at a cut number, split it into the tree, prove zero catalog difference against the old chain in CI, stamp the hosted ledger without touching a product table, and create the São Paulo project from the baseline with a data-only load. Removals come after, as ordinary migrations.

**Numbers.**
- Migration files and lines on disk: 378 files, 190,269 lines, 9.75 MB
- Function definitions and names: 2,706 statements for 2,051 names; 384 names redefined at least once
- Superseded function text: 655 definitions, 49,314 lines, 2.46 MB: 25.9% of all migration lines, 37.6% of function text
- Live function text: 82,001 lines
- Migrations that redefine a function first written elsewhere: 249 of 378; 66 hold only redefinitions
- Most rewritten functions: discard_file 18 versions, case_pulse 13, firm_today 12, firm_cases 9
- drop table and drop column statements: 0 and 0
- pgTAP files, lines, assertions: 366 files, 85,632 lines, 5,553 planned assertions
- pgTAP assertion kinds: ok 2,586; is 2,211; throws_ok 683; structural (has_table and the like) 2
- Fixture repetition in pgTAP: auth.users inserted in 359 files; pg_temp.sign_in defined 229 times; 1,205 pg_temp helpers
- Hot test files: 0003 in 65 commits, 0012 in 27, 0009 in 22, 0041 in 17, 0045 in 13 (of 369 commits)
- RPC names of the code covered by tests, by name: of 1,036: 958 in pgTAP, 116 in round trips, 116 in both, 78 in neither
- Web vitest suite: 322 files, 2,396 tests, 61,622 lines; 38 round trips with 15,023 lines
- Pure test files under jsdom: 215, of which 15 name document, window or a render
- Vitest files that parse migration SQL: 22 (7 read every migration)
- Bytes injected per screen edit by the product guard: 55,448 (marketing guard 21,014)
- Pre-commit harness scripts: 13.5 s for harness:check, harness:test and check:mui-classes
- Reported verification times: ci:verify about 10 min idle; typecheck 46 to 70 min and pgTAP over an hour under load
- Private embedded database clusters left on disk: 52 data-* folders; the default one is 419 MB
- Drizzle mirror: 8,485 lines, 141 of 313 tables, last generated 2026-11-03, 0 importers

**Open questions.**
- How long each CI job and each step really takes was not verified (no access to the workflow runs): add timing per file to run.mjs and read the job durations before choosing what to parallelise first.
- Does the hosted database's catalog equal what the 378 files produce? Three migration files changed after their first commit and a half-written 0120 was once applied; the squash needs a read-only catalog comparison first.
- For the database functions' auditor: the rule living half in PL/pgSQL (1,479 functions) and half in TypeScript is what forces pgTAP, round trips and sync tests side by side; where the rule should live decides the test pyramid.
- For the residue auditor: 279 callerless functions hold 12,511 live migration lines, and 132 tables are empty; which are real removals.
- For the TypeScript organisation auditor: why the app's single tsc program needs a 6 GB heap (884 icon files, MUI types, tests in the same program) was not analysed here.
- For the AI layer or harness owner: HISTORICO.md is 918 KB in 450 lines, ARCHITECTURE.md 347 KB, the product-screen skill 109 KB; whether sessions can still use them as maps.
- Whether the 53 prompt-text assertions in pgTAP should stay once prompts are files under seeds/ with their own versioning.

### migrations-and-tests-1 · A function change is a full copy: 26% of migration text is superseded
(architecture · impact high · effort large · removal candidate: no · confirmed)
655 of the 2,706 `create function` statements are superseded by a later one of the same name: 49,314 lines, 25.9% of all migration lines and 37.6% of function text. 249 of 378 files redefine a function first written elsewhere; 66 files hold only redefinitions. A redefinition copied from a stale version silently drops a branch, and git cannot merge two sessions' changes.
From scratch: One file per function under schema/<domain>/functions, applied as a repeatable object when its hash changes. A three-line change is a three-line diff that git merges. Versioned migrations only for tables, columns, indexes and data moves.

### migrations-and-tests-2 · Whole verification costs an hour, so sessions verify parts
(quality · impact high · effort medium · removal candidate: no · corrected)
The pgTAP suite is strictly serial (one connection, 366 files, 359 building their own auth.users rows by hand) and prints no time per file. By the team's notes it takes about 45 minutes on the dev machine, and passed an hour, with the typecheck at 46 to 70 minutes, only when other sessions loaded the machine; CI's database job is capped at 40 minutes. The build log records the whole pgTAP suite on 37 lines; what sessions verify in parts is mostly the typecheck (15 lines say 'the typecheck of the files touched' or similar). The 'suite was not run whole' of line 107 is the round-trip suite and a broken test stand-in, not a product defect; the defect on record that a partial run let through is 0380 (fixed by 0382).
From scratch: A migrated template database cached by the schema's hash; pgTAP in 4 workers, each on a copy of it; shared fixture functions. Target 3 minutes for the database, 8 for all of CI, under 2 locally for what a change touches.

### migrations-and-tests-3 · ESLint builds the whole type program with no typed rule enabled
(waste · impact medium · effort small · removal candidate: yes · confirmed)
`parserOptions.project` makes every ESLint run (CI's lint, and `eslint --fix` in every commit) build the app's full TypeScript program, the one that needs a 6 GB heap in CI. No enabled rule uses type information. The pre-commit is forced serial because parallel ESLint instances run out of memory.
From scratch: Untyped lint of staged files at commit (seconds); types checked once, by tsc with project references per package. Prettier run once, not also as an ESLint rule.

### migrations-and-tests-4 · One rule, four harnesses: SQL and TypeScript hold the same words with no generated type
(architecture · impact medium · effort large · removal candidate: no · confirmed)
22 vitest files parse the migrations' SQL with regular expressions to prove a TypeScript list equals a check constraint or the arms of a `case`; a 273-line text reader checks table and function names; the Drizzle mirror meant to be the types is stale and unused. All 116 RPC names written in a round trip are also in pgTAP.
From scratch: Types generated from the schema: a wrong `.rpc()` or `.from()` is a compile error. A vocabulary is declared once. This replaces check-db-refs, the mirror and the 22 sync tests.

### migrations-and-tests-5 · pgTAP is filed by migration, with hot files and no shared fixture
(quality · impact medium · effort medium · removal candidate: no · corrected)
There is one pgTAP file per migration or slice (366 files for 378 migrations; 346 of 365 test names match a migration's name, the early ones under a different number), so one domain is spread over many files (8 with 'deadline' in the name, 15 with 'filing'). No fixture is shared: every file runs alone and rebuilds its own people and firms (359 insert auth.users, 354 organizations), and pg_temp.sign_in is defined in 229 files (at least 8 different bodies, the commonest in 108), got in 214, as_backend in 120, 1,205 helper definitions in all, about 15 lines per assertion (85,632 lines, 5,553 planned assertions). Five files are hot: 0003 is in 65 of the repository's 370 commits, 0012 in 27, 0009 in 22, 0041 in 17, 0045 in 13. That is about one feature in three, not nearly every one: of 227 commits that add a migration, 81 touch one of the five and 63 touch 0003. Three of them (0003, 0012, 0009) are catalog-wide guards that packages/db/README.md:98-101 says must fail when a new table arrives, so they are hot by design and the contention is the cost of that design; 0003 is 1,286 lines with 968 before its first assertion. That several sessions edit them at once is not shown by git (one author); only the session notes say so. The tests are mostly behavioural (ok 2,586, is 2,211, throws_ok 683) and worth keeping, but '2 structural of 5,553' counts only pgTAP's schema functions: about 590 lines assert grants or read the catalog through ok/is (has_function_privilege 421, has_table_privilege 79, has_column_privilege 39), and 0012 is a catalog scan.
From scratch: tests/<domain>/*.sql beside the schema's domain, tests/fixtures.sql with two_firms() and sign_in(), and the isolation fixture generated from the catalog so a new table needs no edit of a shared file.

### migrations-and-tests-6 · pgTAP is run inside the database production uses
(risk · impact high · effort small · removal candidate: yes · corrected)
`test:db:remote` and `db:gate:remote` run the pgTAP files against the hosted project, which is also the database production uses (scripts/remote-db-gate.mjs:205-270; the script refuses only local targets). Each of the 366 files runs in one transaction rolled back at the end; 359 insert users, 354 insert firms, and 69 write `platform_settings`. The locks go beyond rows: 0383_content and 0389_content_art_answers drop the live table `public.content_arts` (and a function) inside the transaction, an exclusive lock that stops every read and write of it until the rollback, and five files (0030, 0035, 0048, 0049, 0109) disable triggers on `proceedings`, `import_batches`, `connections` and `cases`, which blocks the live app's writes to those tables until the file ends, with a 120 s statement timeout on a host that lives in swap. That the live app actually waited is an inference from the lock modes, not a measurement. docs/HISTORICO.md:268 records such a run. What should go is the test run against a database production reads (`--test`, `--test-only`), or the gate should refuse that project. The script itself stays: `db:migrate:remote` is the only path by which a migration reaches the hosted database, CLAUDE.md's Safety section names these commands for an ONE development project, and the test run is sound again once production has its own project.
From scratch: No test ever connects to production. A staging project receives the migration and the suite first; production receives only the migration, from the deploy.

### migrations-and-tests-7 · The migration ledger has no checksum, no lock timeout, and the deploy does not apply it
(risk · impact high · effort medium · removal candidate: no · confirmed)
The ledger keeps only the file name, so an applied file edited later is undetectable. Migrations are applied with no `lock_timeout`. The deploy workflow applies no migration and does not wait for CI, so schema and code reach production by different hands, in either order.
From scratch: Ledger with a checksum per file; lock_timeout on every DDL; the deploy applies migrations to staging, runs the suite, applies to production, then promotes the app (expand, deploy, contract).

### migrations-and-tests-8 · A hook injects 55 KB into the session on every edit of a screen
(cost · impact medium · effort small · removal candidate: no · refuted)
`product-screen-guard.mjs` answers every Write or Edit under `(dashboard)` or `components/product` with a reminder plus a digest of the whole component catalog: 55,448 bytes each time, about 14 thousand tokens. Forty edits of one screen repeat 2.2 MB of identical text. The marketing guard adds 21,014 bytes per edit.
From scratch: The guard says its reminder once per session (a marker file keyed by session id) and names the catalog's path; the lint hook after the edit stays, since it reads one file.
Skeptic: Hook stdout re-measured: 55,448 and 21,014 bytes, no dedupe in the source. But 15 session transcripts in ~/.claude/projects (client 2.1.310 to 2.1.337, 2026-10-26 to 12-08) show every hook_additional_context saved to a file, with a preview of about 2,080 characters injected and never the full text. The context cost is about 2 KB per edit, not 55 KB. The real defect: the catalog digest does not reach the model, and each edit writes the 55 KB to disk. Codex path not verified.

### migrations-and-tests-9 · CI applies all 378 migrations from zero twice
(waste · impact low · effort small · removal candidate: yes · confirmed)
The `database` job runs `test:db:embedded` and then `test:db:roundtrip`. Each starts `run.mjs`, which drops the database and applies every migration again, although the runner's own `--then` flag chains tests and a command over one migrated database.
From scratch: One step: migrate once into a template, then pgTAP shards and the seam tests each take a copy.

### migrations-and-tests-10 · 215 pure test files run under a browser environment they never touch
(waste · impact low · effort small · removal candidate: no · confirmed)
Vitest's default environment is jsdom for every file. Only 75 files opt into node. Of the 215 plain `.test.ts` files left under jsdom, 15 mention `document`, `window` or a render; the other 200 test pure functions.
From scratch: Node by default; jsdom only for *.test.tsx through environmentMatchGlobs or a second project.

### migrations-and-tests-11 · The embedded runner has one data folder per checkout: 52 private clusters left on disk
(waste · impact low · effort small · removal candidate: yes · corrected)
run.mjs fixes its data folder (line 131; only the port is a flag), so a second run in the same tree fails while another holds it. Sessions worked around it with patched copies of the runner, each with its own data folder and port, and 52 private PostgreSQL clusters (data-*, 2026-11-10 to 2026-12-07) sit in the git-ignored .cache/db-embedded. Measured: 86 to 405 MB each, about 9.7 GB together (10.1 GB with data, 419 MB). The full pgTAP suite takes about 45 minutes locally by the sessions' notes.
From scratch: The runner takes --data and --port, defaults both from a session id, and removes its cluster when it ends unless --keep.

### migrations-and-tests-12 · The Drizzle mirror is stale and imported by nothing
(waste · impact low · effort small · removal candidate: yes · confirmed)
`packages/db/src/schema` is 8,485 generated lines covering 141 of the 313 tables, last regenerated on 2026-11-03. No file of the app or the packages imports `@flyee/db`. A temporary pull config is tracked in git.
From scratch: One generated types file, rebuilt by the same command that applies the schema, and checked for freshness in CI.

### migrations-and-tests-13 · No automated browser test of the logged area; seam tests run on an emulated PostgREST
(quality · impact medium · effort medium · removal candidate: no · confirmed)
The one Playwright file builds with the Supabase address blank, covers the public site and redirects, and is not run by CI. The round trips run the app's workers over a hand-written 572-line stand-in for supabase-js and PostgREST, which has itself been the source of defects.
From scratch: Five signed-in journeys in CI on a seeded template database behind the real PostgREST binary; seam tests go through the same typed data layer the app uses, with no emulator.

### migrations-and-tests-14 · Migrations never remove anything
(waste · impact medium · effort medium · removal candidate: yes · corrected)
378 migrations contain no `drop table` and no `drop column` (they do drop 46 functions, 83 constraints, 10 policies, 6 indexes and 3 triggers), and the live database has 132 empty tables of 313. The list of 280 functions "with no caller found" is not evidence of dead code: 261 of them have a caller (144 named as string literals in production code through rpc/call wrappers, 114 called inside the latest definition of another SQL function, 18 used by a policy, check constraint, trigger on the auth schema, aggregate or one-off migration statement, 36 with live RPC calls in rpc_calls.json, e.g. lead_followups_owed 2,627). Only 19 remain with no reference found, about 606 live migration lines (670 with old versions), each still to be checked (rls_auto_enable is not in the migrations; seed_test_trips serves the round trips). Not a removal candidate as listed: removing from that list would break sign-up (handle_new_user), RLS policies (shares_firm_with) and the conversation agent.
From scratch: Removal is an ordinary reviewed migration, done after the squash and never inside it, so the squash stays provably equivalent to the old chain.


## infra-topology · Everything that runs and costs

**Summary.** The database is busy 1.69% of one core (70,268 s in 48 days) and holds 147 MB for 5 firms, yet ONE runs about 12 containers, two Postgres servers and five SaaS accounts around it. The software's own share of the bloat: every query is a separate HTTPS request from São Paulo to Virginia (the Drizzle client has zero callers), 79% of 1.54 M requests are robots sharing the users' pool of 10, and 28% are three idle loops. Production and development share one project, and the backup sits inside it without the logins. On the VPS ONE asks for about 11.3 GB of limits: a Chatwoot stack for one firm's panel, LibreOffice and two Chromiums always on for a handful of jobs. Inngest holds no function but is still wired in. Free-plan limits moved the scheduler three times without reducing polling. Recommended: right-size in São Paulo with a separate development project (days, about US$60 a month plus the VPS, to confirm), then direct SQL for server reads and one worker with a job table.

**The auditor's from-scratch design.** Three places, one region (São Paulo), every price an assumption to confirm. (1) Managed Postgres with Auth and Storage: production on a 2 GB instance, a separate small project for development; migrations applied by the pipeline after CI; managed daily backups plus a weekly pg_dump with the auth schema and a bucket sync to storage outside the vendor. (2) The app: server code reads over a pooled SQL connection, setting role and JWT claims per transaction so RLS still isolates firms, one function or batch per screen; supabase-js only in the browser for sign-in and signed uploads; screens told of changes by the server instead of polling. (3) One worker on a Brazilian address: one process, one job table, woken on enqueue with a slow timer behind it; Chromium and LibreOffice started per job; robots on their own connection. No Inngest, no Chatwoot, no second Postgres, no Redis; the WhatsApp Web gateway only where a firm chooses it. One pipeline: verify, migrate, deploy app and worker from one commit, one secret store. Path from today: A, same vendors right-sized (1 to 2 days, no code, about US$60 a month plus the VPS); then B in steps (a db.rpc helper with supabase-js's shape, hottest screens first, the worker's loops to a job table; 3 to 5 weeks beside other work). App hosting: Vercel Pro (about US$20 a seat) or a Node server beside the worker on one 8 GB machine (US$25 to 50), about US$65 to 90 a month all in, still valid at 50 firms.

**Numbers.**
- PostgREST requests since statistics began: 1,542,967 in 48.04 days (32,115 a day)
- Share of requests made by the service role (robots): 79.3% (1,223,297); signed-in users 313,044; anonymous 6,624
- Requests from the three always-on VPS loops: 434,564 (28.2% of all requests), 6,756 s of database time
- Database duty cycle: 1.69% of one core (70,268 s of execution over 48.04 days)
- Memory limits ONE asks for on the VPS: about 11.3 GB and 9.5 CPUs: clock stack 5.1 GB / 4.5 CPU, Chatwoot + OpenWA 6.15 GB / 5.0 CPU
- Callers of the direct SQL client (createDb): 0
- Call sites that go through PostgREST: 1,198 .rpc( + 769 .from( in 415 files
- Backup objects in the project's own bucket: 7,045 objects, 104.6 MB; about 311 uploads per night, 132 of them empty tables
- Chatwoot stack's real load: 1 account, 11 conversations, 129 messages
- Chatwoot kit in the repository with no importer: 8,444 lines in 85 files (robot 2,566, templates 2,605)
- Migrations applied to the database production uses: 376 in 48 days (7.8 a day)
- Supabase services used by the code: Auth, Storage (4 buckets), PostgREST; Realtime, Edge Functions, pg_cron, pg_net, supabase_vault, uuid-ossp: no use found
- Test files mocking a removed Inngest function: 30
- Memory of PostgREST's pool when warm vs host: 10 x 18 MB = 180 MB, plus 224 MB shared_buffers, on 426 MB

**Open questions.**
- Which Supabase plan the project is on, and so whether any managed backup exists today (Nano is the free size; the free plan has none: to confirm).
- The VPS's real size, monthly cost and measured container memory (docker stats): the report uses compose limits only.
- How many of the 4 wa_numbers connect through OpenWA, and whether the OpenWA container (3 GB limit) is needed at all today.
- GitHub Actions minutes per month: three jobs per push with limits of 45, 40 and 60 minutes on a private repository.
- Whether Supabase Auth's SMTP is set to Resend (without it auth e-mails are limited to a few an hour) and whether the auth e-mail templates still carry flyee.club texts.
- Security auditor: the whole relogio.env (VAULT_KEYS, service-role key, vendor keys) is given to all four worker containers, on a VPS shared with another product (apps/web/clock/compose.yml:22-23,54-55,106-107,140-141).
- Background-work auditor: lib/jobs/while-used.ts starts 55 sweeps from each Vercel instance when the clock's mark is older than 15 minutes, which is when the database is slowest.
- Residue auditor: packages/atendimento/base/bot and modelos/ (never run or imported), packages/db/src/schema (no run-time caller), docs/DEPLOY.md (flyee.club), .vercelignore's absent folder.
- Request-path auditor: the edge middleware calls auth.getUser() in Virginia on every matched request, public pages and webhooks with a session cookie included (packages/auth/src/middleware.ts:55-57).
- Whether courts and the DJEN accept requests only from Brazilian addresses: it decides whether the worker must stay on a Brazilian VPS in any topology (platform_settings filing_submit.egress_fixed_ip is false today).

### infra-topology-1 · Every query is its own HTTPS request; the direct SQL client is never used
(architecture · impact high · effort large · removal candidate: no · corrected)
At run time the app reaches Postgres only through supabase-js to PostgREST: createDb has no caller, the Drizzle mirror (8,453 lines) is unused, and the nightly backup is the one direct connection. Every .rpc() or .from() is its own HTTPS request and its own transaction, so work is batched or made atomic only by writing a database function, never across calls. Pages fire their reads in parallel, so the cost is many requests competing for a pool of 10, not serial round trips. No push path is used (no Realtime, no LISTEN), so workers and screens poll, by choice rather than necessity. Moving region shrinks latency, not the request count. The per-page request counts (36 to 40, 107 to 127) were not re-derived.
From scratch: Server code reads over a pooled SQL connection in the database's region, setting role and JWT claims per transaction so RLS and auth.uid() still isolate firms; one function or one batch per screen. supabase-js stays in the browser for sign-in and signed uploads only.

### infra-topology-2 · Production, development and test are one Supabase project
(risk · impact high · effort small · removal candidate: no · corrected)
The production bundle and every development session point at the same Supabase project; only the automated suites (pgTAP, roundtrip) run elsewhere, on an embedded Postgres, while manual walks and the test firms use the shared project. 376 migrations are applied to it: 43 as the baseline on 2026-10-21 and about 333 in the 48 days after (about 6.9 a day), each applied by hand in one transaction and, on Supabase's default DDL watch (not verified in the dumps), each reloading PostgREST's schema cache over 2,057 functions (last load 77.8 s). The deploy pipeline never applies migrations, so schema and code reach production by two unrelated hands. Separate staging and production projects are already on the owner's waiting list.
From scratch: Two projects from day one: production in São Paulo, a small development one. Migrations applied to production by the pipeline, after CI, in the same run that deploys the code. Tests stay on the embedded PostgreSQL, as today.

### infra-topology-3 · The backup lives inside the project it backs up and omits the logins
(risk · impact high · effort small · removal candidate: no · confirmed)
runBackup writes to the bucket 'backups' of the same Supabase project and copies only schema public: auth.users, identities, second factors and stored files are not in it. The firms' file copy is a second bucket in the same project. Losing the project loses data and both copies. It is also the heaviest nightly event: about 311 uploads, 132 of them empty archives.
From scratch: Managed daily backups or PITR as the restore path, plus a weekly pg_dump including the auth schema and a bucket sync, both to storage outside the project and the vendor. No per-table JSONL nightly; public re-collectable data such as market_decisions left out.

### infra-topology-4 · Three idle loops are 28% of everything the database ever received
(waste · impact high · effort medium · removal candidate: no · corrected)
Three idle loops on the VPS (the converter and the art drawer every 5 s, ONE's browser two calls every 10 s) poll PostgREST forever: their four claim functions are 434,564 of the 1,542,967 recorded requests (28.2%) but 9.6% of database execution time (6,756 of 70,268 s), for one firm brand, 6 filing batches and 6 arts. The service role makes 79.3% of all requests (47% of execution time), most of it the clock's sweeps rather than these loops, through the same pool of 10 the users wait on. The idle polls themselves occupy little of that pool, and the 103 pool timeouts are not attributable to them.
From scratch: One worker process and one job table: the app wakes the worker when it enqueues (NOTIFY on a direct connection, or one HTTP call), with a slow timer for what was missed. Robots use their own connection, never the users' pool.

### infra-topology-5 · Five worker containers and 5.1 GB of limits for work done a few times a week
(cost · impact medium · effort medium · removal candidate: no · corrected)
The clock stack runs five always-on services with 5.1 GB and 4.5 CPUs of limits (ceilings, not measured use; the two 1 GB shm sit inside them). The clock itself works every five minutes (about 105 sweeps, 45 of them every beat); the other four (ONE's browser, Gotenberg, the converter, the art drawer) serve work that happened a handful of times in all (6 filing batches, 6 arts, 1 letterhead) while three of them poll the database every 5 s (195,186, 118,335 and 118,330 calls). All four Node services get the same secrets file, and every production deploy (any push not docs-only) force-recreates all five.
From scratch: One worker container; Chromium and LibreOffice started per job and closed after it (a separate short-lived container where court credentials are involved), each given only the keys its job needs.

### infra-topology-6 · A Chatwoot stack with its own Postgres and Redis serves one firm's panel
(waste · impact medium · effort medium · removal candidate: yes · corrected)
The VPS runs chatwoot-rails, sidekiq, Postgres 16 with pgvector and Redis (3.2 GB and 3.5 CPUs of template-default limits; the server's own values not verified) for 1 Chatwoot account. packages/atendimento is a deploy kit (85 files, 8,444 lines, no package.json), referenced only by one test that reads escolhas.json; its robot (2,566 lines) is never started. Its database cost is negligible (5,225 calls, about 110 s). The Chatwoot part leaves by the owner's schedule (four weeks from 2026-12-05, firm by firm, plan round 10); the same kit also deploys OpenWA and its edge route, which stay, so the folder is not removable whole.
From scratch: No second product for the team's panel: ONE's own attendance screen over ONE's own tables from the start (what M7 already built). The kit, its robot and templates never enter the repository.

### infra-topology-7 · Inngest holds no function but is still deployed, synced and mocked
(waste · impact low · effort small · removal candidate: yes · confirmed)
Since 2026-11-14 the serve route registers an empty function list. Still present: the package @flyee/jobs with the inngest dependency, the route /api/inngest and its public prefix in the middleware, INNGEST_SIGNING_KEY on Vercel, a deploy step with five retries, and 30 test files that mock a sendEvent that no longer exists.
From scratch: No job-runner vendor: the scheduler is the one worker. Nothing to sync at deploy.

### infra-topology-8 · Free-plan limits moved the scheduler three times and split the deploy in two
(architecture · impact medium · effort medium · removal candidate: no · corrected)
Free-plan limits moved the scheduler twice in ten days (33 crons at Inngest, then one tick at Inngest run on Vercel on 2026-11-04, then a clock on a VPS on 2026-11-14), the first stop attributed to the quota as most likely, not confirmed. Database polling grew meanwhile (34 sweeps to about 105, plus three workers asking every 5 s). Each move added a part: two deploy targets, two secret stores kept equal by hand, a script installed by hand, every commit authored as one account. Hobby is non-commercial by the repository's own doc.
From scratch: Pick paid tiers sized for the product before designing around quotas: an always-on worker for scheduled work from the start, one deploy that ships app and worker together, one secret store.

### infra-topology-9 · The software's own share of the memory pressure: catalog per connection and a shared pool
(performance · impact high · effort large · removal candidate: no · corrected)
A connection holds 18 MB after one pass of the home's reads alone (catalog cache 8.3 MB, the rest mostly 148 cached plans and 17 compiled PL/pgSQL functions): the cost comes from each page's fan-out into large PL/pgSQL functions over many tables, not from touching all 2,057 functions, and a long-lived pooled connection serving the 533 RPCs in use may hold more. Ten such connections would be about 180 MB (an estimate, not measured) beside 224 MB of shared_buffers on a 426 MB host that also runs Auth, Storage and a Realtime the code never uses. Statement time through PostgREST averages 1.69% of wall-clock (other roles excluded): the shortage is memory, not CPU.
From scratch: A 2 GB instance removes the swap. To stay small at 50 firms: fewer database objects (the schema auditors' findings), robots on their own connection, unused platform services off, and no PostgREST schema cache on the server path.

### infra-topology-10 · A production deploy waits for no check
(risk · impact medium · effort small · removal candidate: no · confirmed)
CI runs beside the deploy, which does not wait for it, and next build skips type and lint errors. A push to main that fails types, tests or the database suite is live within minutes, and the same push replaces the workers on the VPS. The Vercel CLI is installed unpinned and the function region is a dashboard setting, not in versioned config.
From scratch: One pipeline: verify, then migrate, then deploy app and worker from the same commit; the region and tool versions in the repository.

### infra-topology-11 · About 11.3 GB of container limits for 5 firms on a server shared with another product
(cost · impact medium · effort medium · removal candidate: no · corrected)
ONE's two stacks set about 11.3 GiB of memory ceilings and 9.5 CPUs (clock stack 5.1, Chatwoot and OpenWA 6.15) for 5 firms on a VPS shared with another product; the kit's rule of thumb of 14 GB of 16 covers two attendance stacks only, so the 5.1 GiB clock stack comes on top of it (real size, cost and use of the VPS not verified). The VPS is the only place of ONE's browser, the letterhead converter, the art drawer, the panel, OpenWA and the edge proxy; the sweeps that serve what people wait on also run from the app while ONE is used once the clock has been silent for fifteen minutes.
From scratch: One 8 GB machine of ONE's own in São Paulo for the worker (and, if chosen, the app), with a WhatsApp Web gateway added only when a firm chooses it and sized per connected number.

### infra-topology-12 · OpenWA and the single browser are the first infrastructure walls at 50 firms
(cost · impact medium · effort medium · removal candidate: no · corrected)
If firms choose WhatsApp Web (an opt-in beside the official Cloud API), OpenWA's 3 GiB ceiling holds about 6 to 10 numbers by the kit's rule of thumb of 300 to 500 MB each, and 50 such firms would ask 15 to 25 GB. ONE's browser (one of three filing ways) is one Chromium serving one login check or one batch per turn, and one batch can hold it up to 5 minutes for a court's code and 30 for a lawyer's word; its claim is skip locked, so more replicas are a deployment change. Whether these come before other limits (the clock's beat, the PostgREST pool of 10) was not measured.
From scratch: Official Cloud API as the default (no infrastructure per firm); the WhatsApp Web gateway priced into the tier that allows it; the filing worker with a configurable number of browser contexts.

### infra-topology-13 · Deploy documentation and build config still describe the previous product
(quality · impact low · effort small · removal candidate: yes · corrected)
docs/DEPLOY.md, the runbook deploy.yml points to, is half current (ONE's Vercel project, the clock) and half the previous product: Stripe keys (:142, :181, :362), a MUI X Premium licence key (:134), a bilingual waitlist (:188) and the flyee.club domain (:342), none of which the code has. next.config.mjs:16 explains the one-worker build by 'MUI X Premium' (only community packages are installed; whether cpus: 1 is still needed is not verified). .vercelignore's only entry is a folder absent on disk. The address one-platform-two.vercel.app is written in five tracked files outside the app's source: packages/atendimento/escolhas.json (5 lines) and its generated gerado/marca.env, implantacao/sites-dos-escritorios.md (2 lines), and as overridable defaults in .github/workflows/deploy.yml:130 (vars.PRODUCTION_URL) and apps/web/extension/build.mjs:20 (--one / ONE_URL). This is documentation and config residue to clean, with no runtime or infrastructure cost.
From scratch: One short runbook written for ONE: the services, where each key lives, how to restore, how to roll back. The public address read from one setting.


## ai-layer · The AI layer: tokens, latency and storage

**Summary.** The AI layer is not where the money goes today: 1,077 model runs in seven weeks. What it costs is database work around each call. Thirteen per-task queues are polled every beat (142,391 claim RPCs, 4,779 s, 14% of service-role database time, 132 polls per run); each run takes 4 to 6 PostgREST round trips and writes three rows; a screen polls case_pulse while a model writes. On tokens the design is correct but not frugal: no prompt caching (and the request shape defeats it), no batch lane, the input hash is stored and never read, the same file or publication goes to two or three tasks, nothing is streamed to a person, and no firm has an AI budget. None of it hurts at 5 firms; all of it grows linearly with a mass-litigation firm. Worth keeping as built: tasks and prompts as immutable data, the executor over a store interface, input hashed and never stored, masking, the provider circuit breaker, autonomy per firm. Starting over: one job table with three lanes (interactive streamed, background, batch), idempotency by content, one call per document or publication, a cacheable request, two round trips per run, output kept on the domain row only, and an AI allowance per tier.

**The auditor's from-scratch design.** One ai_jobs table replaces the claim columns and the 13 per-task queues: (org, task, subject, input_ref, input_hash, lane, state, attempts, run_after, result_run), one claim with skip locked, woken by the insert and by one safety poll per beat. A long-lived worker on the VPS runs it, so no generation lives inside a serverless request. Three lanes set as data on the task: interactive (a person waits: run at once and stream text to the screen), background (owed within minutes), batch (nobody waits: Message Batches at half price). Idempotency by content: key = hash(task, prompt_version, input_hash) inside the firm; a succeeded run with that key is the answer. One call per piece of content (read-document, read-publication, conversation turn), a small model first and escalation only when unsure. Requests built to cache: system prompt and schema as a marked prefix, stable content before volatile, the robot's filing append-only; cache tokens recorded and priced. Two round trips per run: the claim returns job, payload and prompt id; one finish records, prices, applies and queues the next step in a transaction. ai_runs partitioned by month keeps metadata, hash, tokens and cost; the output lives on the domain row, and on the run only while an approval waits or for 30 days. Spend as data: a monthly allowance per tier checked in the claim, warning at 80%, background lanes waiting and a person taking over at the limit. Kept as they are: tasks and versions as immutable data, the store interface, masking, the circuit breaker, autonomy per firm, rules as code after the model.

**Numbers.**
- Model runs started (seven weeks): 1,077 start_ai_run calls; 772 rows left in ai_runs
- Polling claims made for AI work: 142,391 calls, 4,779 s (132 per run; 14% of service-role database time)
- AI tasks and prompt versions: 51 tasks, 114 versions (0.6 MB); 113 parsed from 91 migrations
- Models in force by task: Opus 2 tasks, Sonnet about 29, Haiku about 19, Gemini 1
- runFirmTask call sites: 49 in 34 files; 33 with an idempotency key, 16 without; 11 of those a person's click
- Readers of ai_runs.input_hash: 0 (no index either)
- cache_control / Batches API uses: 0 / 0
- Largest system prompts (chars): marcacao 18,323; protocolo.tela 13,771; peca.minuta 9,062; conversa 6,118; conferencia 5,767
- Library sent with each draft and revision: up to 60,000 chars (about 18k tokens, estimate) on Opus
- Court robot ceiling: 40 screens x up to 12 readings, a model call per reading when no map is known (court_screen_maps: 0 rows)
- Database cost of a run's bookkeeping: start_ai_run 56 ms mean, finish_ai_run 131 ms mean; 3 rows written
- Direct reads of prompt_versions by workers: 48,073
- Wait before ONE answers a WhatsApp message: 5.5 s fixed, then about a dozen sequential database calls and 1 to 3 model calls
- Stale run timeout: 30 minutes
- AI spend caps per firm or tier: none

**Open questions.**
- Per-task split of the 772 runs, their token totals, failure codes (how many output_truncated) and the sum of ai_spend were not in the dumps: the savings percentages are estimates from prompt sizes and call counts, not from measured usage.
- Is GEMINI_API_KEY set on Production? If not, audio accounts and audio hearing reports fail there as provider_not_configured (environment not read).
- What function duration does the Vercel plan give after() work? A 240 s draft inside a Hobby function was not verified.
- Batch lane and the owner's rule that a hearing must reach the agenda while still ahead: which tasks may wait up to an hour is a product choice (triage of today's capture probably not; backfills, content, site, costs yes).
- Reusing a reading of an identical public DJEN text across firms would save more than within one firm; whether that is acceptable under the isolation rule is the owner's.
- For the clock and sweeps auditor: the 13 AI claim functions are 11.6% of all service-role requests; for the database functions auditor: approvals carries 13 triggers, one or two per task, and 52 claim_* / 107 record_* functions exist.
- For the live-and-polling auditor: case_pulse polling during a model's generation multiplies with model latency (about 50 s of database time per draft, estimate).
- For the security auditor: privacy of payroll, finance and résumé readings depends on the task's shadow flag in the ai_runs policy; a task published without it would expose those outputs to every member of the firm.
- The daily backup copies ai_runs outputs (personal data) into 7,045 backup objects: retention of those belongs to the infrastructure auditor.

### ai-layer-1 · Thirteen private AI queues, each polled every clock beat
(architecture · impact high · effort large · removal candidate: no · corrected)
Each kind of AI work has its own claim_* function, claim columns and record_* function, and the clock polls each about once per beat whether or not work exists: the 13 queues named made 142,391 claim calls (4,779 s, 14% of service-role time) against 1,077 model runs in all (at least 132 polls per run), plus 48,073 prompt_versions reads by five readiness checks. More AI queues exist beyond the 13 (claim_finance_receipts, claim_money_statements, claim_site_pages/articles, funnel_due, content, hiring). claim_publication_triage runs a stale-claim UPDATE and a SELECT on every call, both backed by partial indexes (publications is 321 rows, 54 columns), mean 27.7 ms: the cost is the per-call round trip and statement count, not a table scan.
From scratch: One ai_jobs table (org, task, subject, input_hash, lane, state, attempts, run_after) and one claim function with skip locked, woken by the insert and by a single safety poll per beat; queue state leaves the domain tables.

### ai-layer-2 · The input hash is stored and never read; most keys carry the claim number
(waste · impact medium · effort medium · removal candidate: no · corrected)
ai_runs.input_hash is written on every run and has no reader and no index; start_ai_run dedupes only by the caller's idempotency key. About 22 of the 33 keyed call sites build that key from the claim number or a per-claim attempt counter (the document check's sha + attempt included, since the attempt rises at each claim), so a worker cut after finish_ai_run and before record_* pays a second model call for the identical input at the next claim; only the draft and library-import run_key and a few id-only keys survive a reclaim. 16 of 49 call sites pass no key: 14 started by a person's action, 2 the court robot's screen readings. No reuse by content exists across publications with the same text. How often a duplicate paid call happened was not measured.
From scratch: Key = hash(task, prompt_version, input_hash) inside the firm, indexed; a succeeded run with that key is the answer before any call. A re-claim costs nothing and boilerplate texts are read once per firm.

### ai-layer-3 · No prompt caching, and the request shape would defeat it
(cost · impact medium · effort medium · removal candidate: no · confirmed)
The Anthropic provider never marks a cacheable prefix. The ledger has no cache rate either, so enabling it today would under-report cost. Stable content is placed after volatile content: the draft's 60,000-char library comes last, canonicalJson sorts the firm profile after the messages, and the court robot resends a 13.8k-char system prompt and a rebuilt history on every screen reading.
From scratch: System prompt and schema as a marked prefix (1 h TTL on conversation and robot), user content ordered stable first, the filing as an append-only exchange, cache tokens recorded and priced. Estimate: 30-40% of input cost on conversation, 50-70% on the robot.

### ai-layer-4 · The same file, publication or conversation is sent to two or three tasks
(cost · impact medium · effort medium · removal candidate: no · confirmed)
A file received on WhatsApp is sent whole to the kind classifier and then again to the document check. A publication's text goes to triage, then to the deadline or hearing reading, then to the action reading. One inbound message can run route, intake and conversation tasks in sequence, and the funnel sweep reads the same 30 messages again. Each call also pays its own 4 to 6 database round trips.
From scratch: One call per piece of content: read-document returns kind, check and fields; read-publication returns category, deadline or hearing and what it asks; a turn returns route, reply and funnel stage. A small model first, escalating only what it marks unsure.

### ai-layer-5 · Nothing a model writes is streamed to a person
(ux · impact high · effort medium · removal candidate: no · confirmed)
Every answer is a structured JSON read whole; streamChat has one caller, the account health check. Twelve call sites run a model inside a person's request (suggest a reply, the night summary, readings of finance, payroll, admission, POP and fee documents, the passenger's upload on the client link, the test phone) plus each screen of the extension's filing. The person sees a spinner; the provider allows 90 s and one retry.
From scratch: An interactive lane that streams text into the screen (the suggestion, the summary, the piece), with the structured part as a short trailing answer; a document reading shows its fields as they arrive.

### ai-layer-6 · A four-minute draft runs inside a serverless request while the screen polls the database
(performance · impact medium · effort medium · removal candidate: no · corrected)
The piece (Opus, up to 16,000 tokens, capped at 240 s) is generated inside after() of a web request when a person's or a client's action starts it (the VPS clock's sweep takes what that leaves). The open case screen follows it by polling case_pulse: 1.5 s (first 30 s after an action) or 2 s between an answer and the next ask, at 372 ms of database time each, so about 2 to 2.6 s per cycle. For a draft that used the whole 240 s that is an estimated 95 to 125 polls and 35 to 47 s of database time. A cut worker leaves the run 'running' for up to 30 minutes before the draft is retried.
From scratch: Long generations run in the long-lived worker on the VPS that already hosts the clock; the screen follows the stream or one realtime event, never a 1.5 s poll of a 12 kB function.

### ai-layer-7 · Four to six database round trips and three rows for every model call
(performance · impact medium · effort large · removal candidate: no · confirmed)
One model call costs a claim, a read of the work, start_ai_run (which returns the whole system prompt and schema each time), finish_ai_run, a record_* and often an apply_*, each a separate HTTPS call to a database 120 to 220 ms away; it writes ai_runs, a 1:1 copy in ai_spend, and an audit_events row. A conversation turn makes on the order of a dozen sequential calls before the passenger is answered, after a fixed 5.5 s wait.
From scratch: Two trips per run: the claim returns job, payload and prompt id (immutable versions cached in the worker); one finish records, prices, applies the answer and queues the next job in a single transaction. ai_spend becomes a daily rollup.

### ai-layer-8 · No batch lane for work nobody waits on
(cost · impact low · effort medium · removal candidate: no · corrected)
No batch lane exists: every run is a synchronous call at full price, and the Message Batches API is used nowhere. The work that truly has nobody waiting is narrower than listed: the sweep-only rounds (marketing cost channels, the first reading of 30 days of publications, the weekly content plan, site articles and diagnoses, résumés sent by applicants). Content pautas, site pages, the firm profile, area scripts and statement categorization are also started by soon() after a person's action with a screen following them, so only their sweep-driven share could go to a batch. The portfolio import calls no model itself. With 772 runs in all, the saving today is small.
From scratch: A lane column on the job: interactive, background, batch. The batch lane collects jobs into Message Batches and joins results by custom_id = job id; the task's data says which lane it may use.

### ai-layer-9 · No AI budget per firm or tier; the ledger is the operator's only
(risk · impact medium · effort medium · removal candidate: no · confirmed)
Nothing caps, budgets or alerts on what a firm spends on models. usage_ledger measures cases, seats and WhatsApp numbers; ai_spend is read only by the operator console. The only limits are per-activity throttles and attempt counts. A firm that imports a large portfolio or loops a filing robot spends without a ceiling, and the plan's 'AI included in a tier' has nothing to stand on.
From scratch: A monthly AI allowance per tier as data, checked inside the claim: warn at 80%; at the limit batch and background lanes wait and the interactive lane hands the work to a person, said as such. A token count before any oversized call.

### ai-layer-10 · A run's whole output is kept for ever, a second copy of the firm's data
(risk · impact medium · effort medium · removal candidate: no · confirmed)
The input is never stored (good), but the full output stays in ai_runs.output with no retention: database functions read the answer from the run, so a transcript, a piece or an identity reading lives in the run and in its domain row, and in every daily backup. erase_person clears the runs of a person's documents and statements only, not those about their conversation, interview or drafts.
From scratch: ai_runs partitioned by month holds metadata, hash, tokens and cost; the output moves to the domain row at finish and stays on the run only while an approval waits or for a set window (30 days), so retention and erasure are one rule.

### ai-layer-11 · Seven Sonnet tasks run at the default effort on small output caps
(quality · impact low · effort small · removal candidate: no · confirmed)
Seven Sonnet prompt versions set no effort, so they run at the model's default (high on Sonnet 5.5) with thinking spent from the same max_tokens: atendimento.entrada (600) and atendimento.duvida (700) sit in the passenger's conversation path, where this adds latency and risks output_truncated. Haiku tasks with caps of 200 to 300 tokens have the same exposure.
From scratch: Effort and cap are required fields of a version, set per lane (low for chat and classification), and the operator console shows the truncation rate per version beside its accuracy.

### ai-layer-12 · Model tier chosen by copy, not by measure
(cost · impact low · effort small · removal candidate: no · corrected)
Plain field readings (identity and address documents, filing receipts, invoices, costs, admission papers) run on Sonnet at 20 times Haiku's token price, while the firm's site pages, articles, content pieces, their OAB reading and the marketing cost reading run on Haiku because their first versions copied the funnel reader's model; no measure or reason is recorded for either choice. conteudo.pauta is at version 5 live (6 on disk with 0399), with up to four extra calls per piece (two OAB correction rounds, two fitting rounds); whether a larger model would need fewer is not measured.
From scratch: A tier per task set from a small eval set kept with the task; a cheap model answers first and escalates what it marks unsure. Opus stays on the piece, Sonnet on deadlines, hearings and the document check.

### ai-layer-13 · Audio transcription names a provider production may have no key for
(risk · impact medium · effort small · removal candidate: no · confirmed)
caso.relato.transcricao is the one task on Gemini (gemini-3.6-flash). CLAUDE.md lists only ANTHROPIC_API_KEY among the keys set on Production, and the executor records provider_not_configured rather than falling back, so a passenger's audio account and a hearing report by audio would fail there. The environment was not read: to be confirmed.
From scratch: The operator console refuses to publish a version whose provider has no key in production, and the health check covers every provider a version in force names.

### ai-layer-14 · Unused providers and functions in the AI package
(waste · impact low · effort small · removal candidate: yes · corrected)
No prompt version in the migrations names OpenAI or OpenRouter, so openai.ts (257 lines), openrouter.ts (210) and strict-schema.ts (131, imported only by openai.ts), with 366 lines of tests, serve no seeded task; they stay reachable only if the operator picks that provider in /admin/ai (live prompt_versions not verified). record_ai_spend (0014) has no caller but pgTAP 0019 and is removable with that test. ai_model_price is live: ai_spend_cost calls it for every run's price. Temperature 0 is sent to Gemini, OpenAI and OpenRouter; only the Anthropic provider drops it.
From scratch: Two providers behind the interface (the one in use and the fake); another joins with the first task that names it, with its contract test.


## ux-data-flow · How fast and how robust the screens feel

**Summary.** Every screen is one loader awaiting all its reads behind one whole-page boundary (0 Suspense inside pages, 1 error.tsx), and every change re-reads the whole route (156 router.refresh, 210 revalidatePath, 0 optimistic writes, no client cache). So content waits for the slowest card (the home's list, 0.45 s, waits for a 3.9 s side card), one failed read of 30 blanks a case, and a write costs one or two full readings (a case is about 110 round trips). Reads also go through server actions, which Next runs one at a time in the same queue as the person's writes. On the client's page a failed read can say nothing is owed. The client's page polls by re-reading itself, each poll writes, and that write re-reads the firm's open case every 10 s. The full 1.08 MB message catalog ships on every page, and a white overlay hides the skeleton on hard loads. All of it is design; the host only makes it daily. Keep: the loader states, useCaseAction's words, pulse before rows, tabs by replaceState, database-paged lists, one-function writes. From scratch: a read model and a boundary per card, row versions, a client cache keyed by version, writes that answer with the card.

**The auditor's from-scratch design.** A shell with no awaits: who the person is comes from the verified token or one cached context. Each page is a static frame of card slots; each card has one read function answering {version, data}, in its own Suspense and error boundary that says its own failure in place. Tabs load on first open, their marks come with the top card; reference tables are cached per deploy. Versions, not hashes: cases.version and firm_versions(org, topic), bumped by triggers only on what a person can see; the pulse is a primary-key read, optionally pushed over one Realtime channel per firm. A client cache (TanStack Query, MIT) keyed by card and version; reads are parallel, abortable GETs (route handlers or PostgREST under RLS), never server actions. A write function returns the new version and the card's new read model: the card patches itself and the lock is the card's, for one round trip; optimistic only for reversible acts (a chat bubble, a task moved), never a legal act. The header counts an indexed attention_items table the home's list also reads. The client's page is one client_link_page(token), server-rendered with small islands, its own message namespace, a poll of one version. Estimates, not measured: a case from about 110 round trips to 2, a write from 100-240 to 1, the header from about 20 per navigation to 1. Kept: the loader states, useCaseAction's words, pulse before rows, tabs by replaceState, database-paged lists, one-function audited writes, soon().

**Numbers.**
- Loading boundaries (all whole-page PageSkeleton): 50
- Suspense boundaries inside pages: 0 (2 in all: dashboard-shell.tsx:62 and auth/layout.tsx)
- Error boundaries: 1 (app/(dashboard)/error.tsx); no global-error.tsx, none on /c, /t, /vaga
- Loaders answering kind:"error" for the whole page: 88 files
- router.refresh() calls: 156 in 84 files
- revalidatePath calls: 210 in 80 files (34 on /casos/${id}, 25 on /inicio)
- Views that refresh and import actions that revalidate: 43 of 84 (upper bound of double reads)
- useOptimistic / unstable_cache / revalidateTag / staleTimes / Realtime channels / SWR or react-query: 0 / 0 / 0 / 0 / 0 / 0
- Server actions, and how many are reads by name: 625 exported in 127 files; 98 reads
- Screens that follow a pulse / that keep the last good drawing on a failed refresh: 7 / 1 (the case)
- Message catalog sent to the browser on every route: 1,077,962 bytes raw, 255,729 gzip (product namespace 941,396)
- Database time of the functions one home view calls, by recorded means: 18.6 s summed; slowest firm_one_timeline 3,942 ms; firm_today 452 ms
- Results whose failure blanks the case screen: 30
- Case screen client code mounted for six tabs: 21,965 lines of TSX, 0 memo
- Share of signed-in database time spent on the ten attention functions: 15,965 s of 36,791 s (43%)
- Client page /c/[token]: round trips and database time per view or 10 s poll: 19 round trips in 5 hops; 1.66 s by recorded means
- Case action timings: OWN_DRAWING_MS 4 s, then a second reading; lock up to LAND_LIMIT_MS 20 s
- Conversation rows that are prefetching links: up to 60 (CONVERSATIONS_SHOWN), each through the middleware's getUser (estimate, not seen on the wire)

**Open questions.**
- Request path (request-fanout): the middleware calls getUser on every navigation, action, refresh and link prefetch, and the layout adds five reads; the menu's prefetch={false} is a patch for that cost.
- Live and polling: what case_pulse and firm_pulse compute, worker bookkeeping inside the hashed rows, and how often a mark moves.
- What ships to the browser: production bundle sizes per route were not measured (no production build on disk; .next is a dev build); /c/[token] is one client tree of 4,961 lines importing lib/cases/cases.ts and lib/modules/registry.ts.
- Not verified on the wire: that router.refresh() and revalidating actions re-send the 1.08 MB catalog (one network trace settles it), and that the inbox's 60 row links each prefetch through the middleware.
- Residue: public/initial-loader.css and .js come from the template; app/(dashboard)/error.tsx:13 still speaks of clinical payloads.
- Database functions: sendMessage awaits the vendor delivery inside the action (lib/whatsapp/actions.ts:121-139); whether the answer should come before the delivery is a product choice for the attendance screen.
- Owner's decision kept: one action at a time on the case (canvas of 2026-11-10). With writes that answer with their card the lock could be the card's; whether the owner wants it per card or per case is theirs to say.
- Layout: firm_finance_access failing removes the finance menu with no word (app/(dashboard)/layout.tsx:74, 92-93).

### ux-data-flow-1 · One loader and one boundary per page: content waits for the slowest read
(architecture · impact high · effort large · removal candidate: no · corrected)
Each dashboard page awaits its reads in one loader behind a whole-page loading.tsx (50 of them; 2 <Suspense> in the app, none inside a page); 39 files return kind:"error" for the page (27 page.tsx), 88 only mention it. On the home, firm_pulse is awaited, then one Promise.all of 29, so firm_today (452 ms mean) and firm_pending (352 ms) wait for firm_one_timeline (3,942 ms mean over 38 calls) and firm_home_numbers (2,483 ms over 42 calls), means measured on a host in swap; the home's RPCs sum to about 18 s of database time. A few reads are already deferred to client effects (header pending center, case forecast).
From scratch: A static shell with card slots; one read function per card, each in its own Suspense and error boundary, the attention list first. Cards stream as they answer and fail alone, each with its own retry in place.

### ux-data-flow-2 · After a write the whole route is read again, often twice; nothing is patched in place
(performance · impact high · effort large · removal candidate: no · corrected)
Actions call revalidatePath (210 in 80 files; the answer carries the route rendered again) and about 50 views also call router.refresh() (156 in 84 files), so many writes read the route twice. The case already avoids it: settle waits up to 4 s (a ceiling) for the action's own drawing and asks a second reading only when that drawing does not come or is older than the database mark, with controls held up to a 20 s ceiling. A chat message awaits the vendor inside the action, then the inbox is read twice. useOptimistic is never used; the only writes shown at once are card moves on the shared Board (tasks, funnel, content, vacancies) and the attendant's test phone.
From scratch: The write function returns the new version and the card's new read model; the card patches itself, the lock is the card's and lasts one round trip. Optimistic only for reversible acts (a chat bubble, a task moved). No revalidatePath, no router.refresh.

### ux-data-flow-3 · Reads through server actions share Next's one-at-a-time queue with the person's writes
(architecture · impact high · effort medium · removal candidate: no · confirmed)
Next 15.5.18 runs router actions one at a time: a server action or refresh waits behind a pending one, and a navigation discards a pending action and then dispatches a full refresh. 98 of 625 actions are reads. The header's readPendingCenter (12 reads) fires at each path change and each minute with no in-flight guard, so a write waits behind it; the search's Promise.all of two actions runs in a row.
From scratch: Reads are parallel, abortable GETs (route handlers, or PostgREST under RLS as the pulses and the bell already do), with a client cache; server actions only for writes that need the server's secrets.

### ux-data-flow-4 · The case: 30 results whose failure blanks it, six tabs always loaded, seven reads that fail as empty
(architecture · impact high · effort large · removal candidate: no · corrected)
loadCase returns kind:error when any of 30 results fails (six are reference lists equal for every case, read uncached at each open, courts twice). All six tabs' data is read at every open and every re-read, and all six panels mount hidden (a recorded choice of the tabs canvas of 2026-11-25, so a card is found by its anchor and typed text is kept). Nine reads become an empty list on error (load-case.ts:459, 531, 537, 560, 680, 681, 682, 684, 699), among them the sessions of judgment and the judgment paths.
From scratch: case_top (steps, what holds, the marks of each tab) plus one read per tab, loaded on first open; each card fails alone and says so; courts, airlines and acts cached per deploy.

### ux-data-flow-5 · On the client's page a failed read is shown as nothing owed
(risk · impact high · effort small · removal candidate: no · confirmed)
readClientTasks turns an error of client_link_signatures, _terms, _statements, _course, _piece_facts, _judgment_paths, _publication_news or _residence into an empty list, under anon's 3 s statement timeout. clientStanding then counts fewer steps: a client can read that all is done with a contract still to sign. /c has no loading.tsx and no error.tsx.
From scratch: One client_link_page(token) answering every section with its own ok flag; a section that could not be read says so with a retry, and the head never counts as done what was not read.

### ux-data-flow-6 · A live refresh that fails replaces a good screen; the attendance loses the typed reply
(ux · impact high · effort medium · removal candidate: no · confirmed)
Only the case keeps its last good drawing. On the home, the attendance, Funil, Conteúdo, Site and the filing queue, a pulse-triggered refresh that answers error replaces the content with an alert. On the attendance the composer unmounts and its text (component state, no draft kept) is lost. The attendance and the Site never read useLiveRead's failed flag.
From scratch: A card keeps its last data when a re-read fails and says since when; drafts live outside the data tree (kept per conversation); every live card shows a failed check.

### ux-data-flow-7 · Home and header: one read blanks all, others vanish or under-count in silence
(quality · impact high · effort medium · removal candidate: no · confirmed)
firm_today failing returns error for the whole home. Six cards hide with no word when their read fails. Eight attention reads answer null on error and pendingGroups leaves their lines out, so the home's list and the header's badge say less than what waits, as if current.
From scratch: One indexed attention_items table kept by the writes that open and settle a wait; the badge is its count and the home's list its rows, so they always agree, and a failed read is one message.

### ux-data-flow-8 · The firm's open case re-reads itself every 10 s while a client's page polls
(waste · impact medium · effort small · removal candidate: no · corrected)
While a client's page polls (router.refresh() every 10 s for up to 5 minutes while a document waits, and again after they finish until the papers show), each refresh runs client_link_open, which sets last_opened_at = now(); case_pulse hashes whole client_links rows, so the case's mark changes at every poll. A lawyer with that case open reads all of it again at each pulse that sees a new mark: every 20 s when idle, up to every 10 s while ONE works there. The only visible change is the link's "last opened" time. One client refresh is 19 round trips and about 1.66 s of database time by the recorded means of its 15 client_link_* reads.
From scratch: The client's page polls one version number; a visit is recorded apart from the rows a screen's version covers; a version moves only on what a person can see.

### ux-data-flow-9 · The full message catalog ships on every page, and again on every refresh
(performance · impact medium · effort medium · removal candidate: no · corrected)
The root layout hands the whole catalog to NextIntlClientProvider on every route, /c/[token] and sign-in included: about 996 KB minified (about 250 KB gzip; the 1,077,962 B figure is the pretty-printed file on disk), 96% of it the product namespace (956,976 B). router.refresh() (156 call sites) and revalidating actions re-render from the root (Next's refresh reducer marks the root segment 'refetch'), so they would carry it again; not verified on the wire.
From scratch: Server components translate on the server; a client island receives only its own namespace (the client's page a few kB).

### ux-data-flow-10 · A white overlay hides the streamed skeleton on every hard load of the logged area
(ux · impact medium · effort small · removal candidate: yes · corrected)
#initial-loader, a fixed full-screen white layer (spinner commented out), covers every page but the public site and /c/ (dashboard, /auth, /t, /vaga, /acordo, /convite, /parceria, /verificar, /assinatura) until the first of: React hydrating the root (instant, no transition is defined; display:none 500 ms later), window load + 300 ms, or 5 s. Streamed skeletons are never the first paint of a hard load; they show only if the stream outlasts hydration. Removable, but whether the shell flashes without it needs a visual check (not verified).
From scratch: No overlay: the server's first bytes are the shell and the skeletons, visible before any script runs.

### ux-data-flow-11 · The setup shown on /inicio pays the home's 29 reads first, at every step
(waste · impact medium · effort small · removal candidate: no · corrected)
The setup shown in place on /inicio is decided only after firm_pulse and the home's Promise.all of 29 entries (28 backend reads, several of them multi-query); then loadSetupState reads 21 more. Each step saved re-renders /inicio and pays the home's reads again to discard them, through router.refresh() in some steps and the action's revalidatePath('/inicio') or ('/', 'layout') in others. The person's own setup pays the same, through its actions' revalidation (it has no router.refresh). /configurar already loads the setup without the home's reads.
From scratch: The gate decides setup or home from one small read before any card loads; a step saves and patches its own state.

### ux-data-flow-12 · The books are read whole at every open and after every save
(performance · impact medium · effort medium · removal candidate: no · corrected)
Each of finance_entries, finance_statement_lines and finance_bills is read whole with fetchAllPages at every open of its own page (/financeiro/lancamentos, /conciliacao, /contas; the books' home, settings and reports read none of them) and handed to a client view. After a save the action revalidates the whole /financeiro layout and the view calls router.refresh() too, so that page's list is read whole twice per save. It is a recorded pattern (app-ux.md: 'a list read whole'), free with 7 bills, and grows linearly with a real firm's rows.
From scratch: Keyset pages and totals computed in the database, as firm_cases, firm_people, firm_inbox and firm_deadlines already do.

### ux-data-flow-13 · No client memory: every visit to a screen reads all of it again, through three data paths
(architecture · impact medium · effort large · removal candidate: no · corrected)
No data cache exists on client or server: dynamic pages have a 0 s client stale time (Next 15.5 default, no staleTimes in next.config.mjs), so every forward navigation (link, menu, router.push) reads the page's data again; only browser back/forward restores Next's cached drawing, with no read. The primary menu items and the overview link do not prefetch; the submenu's items (secondary-item.tsx:157) use the default prefetch, which brings only the loading shell. Data reaches the browser by three paths (page loaders, about 95 read server actions, the browser Supabase client in 65 files) whose only shared invalidation is revalidatePath/router.refresh for the first path; the pulse stamp covers 7 screens and SCREEN_CHANGED reaches the bell alone.
From scratch: One client cache keyed by card and version, fed by one read path; a screen seen before paints from it at once and revalidates only when its version moved.

### ux-data-flow-14 · A screen restored from the router's cache says it was checked now and first asks 20 s later
(quality · impact low · effort small · removal candidate: no · confirmed)
useLiveRead sets checkedAt to now whenever it mounts with a stamp, and first asks the pulse after pulseDelay (20 s when idle). A case or home restored from the router's cache (browser back) shows a drawing minutes old with the time of now.
From scratch: A cached card carries the time of its own read and is checked against the version at mount.


## security-and-invariants · What a reorganization must preserve, and what the guarantees cost today

**Summary.** Isolation between firms is sound: 20 of 20 sampled exposed functions and 24 of 24 sampled service-role uses bind the firm correctly, and a scan of all 708 exposed definer functions found no cross-firm path. The cost is in the model around the checks, not the checks. 732 functions are callable from the internet, yet the browser itself calls 22: the app is already server-only and pays for browser-direct access. Every server request re-derives identity with 2 auth calls and 4 database calls (24% of signed-in database requests, 7.2% of their time, an estimated 480 to 880 ms of hops). Policies call a definer function per row; 231 triggers repeat one support-session check. One real weakness: the platform operator is not fenced by the second factor (37 of 43 operator write functions, 12 directly writable tables, requireSuperadmin). Starting over: database reached by the server only, RLS as the single fence on a transaction-local firm, about ten exposed functions, with the vault, default-deny grants, in-transaction audit and two-firm tests kept as built.

**The auditor's from-scratch design.** Database reached by the server only, with RLS kept as the single fence under it. The server verifies the session token locally (no network call), opens one transaction per request on a pooled direct connection as a non-owner role, and sets app.user, app.firm, app.role, app.aal and app.support with SET LOCAL. Every firm table carries one generated policy for all commands, org_id = (select current_firm()); if the server forgets to set the firm the answer is zero rows. Reads are SQL under RLS, a whole screen in one transaction. Only writes that must commit with their audit event stay as database functions, with no firm argument and no grant to a browser role. A support session is a READ ONLY transaction. The operator is a separate role assumed only at AAL2. Pages by token go through the server, which resolves the hashed token to firm, case and person; nothing is granted to anon. Membership changes bump a version the first query checks, so a removed person loses access at once. About ten functions (the pulses) stay exposed for the browser.

Removed, as estimates from the counts: about 720 of 732 public endpoints, 349 in-body membership checks and about 2,261 guard lines, 231 triggers, 437 role re-checks, 322 firm arguments, 6 identity calls per request down to 0 or 1, per-row policy calls down to one initplan per query.

Kept as built: default-deny grants and their catalog test, the vault, in-transaction audit with derived actor type, hashed tokens, begin/record around vendor calls, two firms in every test. Cheaper first step if a rewrite is not wanted: firm and role as token claims with current_firm(), which keeps PostgREST and the 732 endpoints.

**Numbers.**
- Functions executable by a signed-in person: 732 (709 security definer, 23 invoker helpers); 46 of them also by anon
- Exposed definer functions by kind: 447 volatile (writes), 261 stable or immutable (reads)
- RPCs and tables the browser itself calls: 22 RPC names and 25 tables, from 65 files that import the browser client
- Exposed definer functions never called as authenticated since 2026-10-21: 491 of 709 (upper bound: the statistics evicted entries 130 times)
- Identity bootstrap per server request: 2 auth-server calls + 4 PostgREST calls, 4 sequential hops; about 140 ms of database time (sum of four means)
- Share of signed-in database traffic spent on identity: 75,906 of 313,044 requests (24%); 2,655 s of 36,791 s (7.2%); org_entitlements alone 2,098 s
- Policies: 315 by latest name in the migrations (323 live): 294 for select, 12 for all; 167 call is_org_member, 70 is_superadmin, 30 finance_reads; 0 in initplan form
- Exposed definer functions that take the firm as an argument: 322 of 708
- Guard code in function bodies: 349 definer bodies check membership, 268 check the support session, 83 the second factor; about 2,261 guard lines (pattern count)
- Support-session triggers: 231 of 472 triggers, on 231 tables
- Operator-only write functions without a second-factor check: 37 of 43; plus 12 tables writable by a policy on is_superadmin() alone; 61 tables readable across firms by the operator
- Firm-side write functions that reach a second-factor check: 151 of 379; 373 of 379 reach the support-session check
- Audit writes: 422 live definer functions insert the event in the same transaction; 38 recordAudit calls in 23 TypeScript files are separate round trips
- Service-role client in the app: 301 createServiceClient() calls in 113 files (36 server-action files, 9 route handlers, 0 pages); 24 uses in 12 files read, all bound to the session's firm
- Sample of exposed functions: 20 of 20 validate the caller (every 35th of 709 by name); whole-surface scan: 16 of 708 with no caller check, 2 of them minor leaks
- Backend-only functions with a redundant role check: 437 of 1,148 backend-only definer functions
- pgTAP suite: 366 files, 5,553 planned assertions, 351 files act as a signed-in caller, 683 throws_ok lines

**Open questions.**
- Does the auth server force platform operators to enrol a second factor, and what is the token lifetime? Not verified (no connection allowed); it decides how exposed finding 1 is in practice.
- Does the installed auth client answer getAuthenticatorAssuranceLevel without a network call? Not verified for the installed version; if it does not, the bootstrap is 7 calls, not 6.
- The rule 'the service-role client is never handed to an AI tool' was not checked in packages/ai or the agent code.
- Whether the browser pulses must stay direct to Supabase (to spare Vercel invocations on Hobby) decides how many functions stay exposed in the from-scratch model: an infrastructure trade-off.
- Residue (another dimension): apps/web/src/middleware.ts:131-200 still handles the previous product's coupon, currency and attribution cookies on every request.
- Residue (another dimension): track_product_event (0007) accepts only two upsell.* events and cost 413 s of database time over 1,561 calls.
- Database functions (another dimension): firm_content_pulse (0389) tests to_regclass and runs dynamic SQL on every poll.
- Infrastructure (another dimension): the firm-files-copy bucket doubles every stored file (57 objects, 16.7 MB each side).
- The live policy count is 323 and the migrations give 315 by latest name; the 8 of difference were not reconciled (no policy dump among the facts files).

### security-and-invariants-1 · The operator role is not fenced by the second factor
(risk · impact high · effort small · removal candidate: no · corrected)
The database does not fence the operator role by the second factor: 36 of 42 exposed volatile operator-only functions (set_user_superadmin, admin_delete_account, set_org_plan, grant_entitlement, publish_prompt_version) and 12 tables with `for all using (is_superadmin())` accept an AAL1 token sent straight to PostgREST. In the app, an operator is always asked for a factor (second_factor_required, 0069:260) and an enrolled AAL1 session is redirected by the middleware; requireSuperadmin() checks only the flag, so resetUserMfa is open to an operator with no factor enrolled. Firm side: 151 of 404.
From scratch: The operator is a separate database role the server assumes only for a session at AAL2; no table is writable by a policy on a profile flag; every operator act is a function that audits in the same transaction.

### security-and-invariants-2 · Identity is re-derived over the network on every server request
(performance · impact high · effort medium · removal candidate: no · confirmed)
Each page render and each server action validates the session twice at the auth server (middleware, then getMemberContext) and then reads memberships, profiles, product_modules and org_entitlements: 6 network calls in 4 sequential hops between São Paulo and Virginia before the first business query.
From scratch: Verify the token locally on the server (no network), carry firm, role and function in the session, and read entitlements with the page's first query or from a per-firm cache invalidated on change: 0 or 1 call instead of 6.

### security-and-invariants-3 · 732 public endpoints for a browser that calls 22
(architecture · impact high · effort large · removal candidate: no · corrected)
732 functions are reachable by any signed-in person through the public PostgREST endpoint (46 by anyone), while browser code calls only 22 of them from 65 files; the rest are called by the Next server as role authenticated with the person's token. The execute grants and the checks inside each function are therefore required by the server's own calls and are the product's single authorization layer. What a server-only database path would remove is the public reachability of about 710 functions, not the checks.
From scratch: The server is the only database client; about ten functions (the pulses) stay exposed. Reads are SQL under RLS in one transaction per screen; only atomic writes stay as functions, granted to the server's role alone.

### security-and-invariants-4 · The caller passes the firm and each function proves it again
(architecture · impact medium · effort large · removal candidate: no · corrected)
321 of 707 exposed definer functions take the firm as an argument and 316 of them prove the caller's membership again (401 membership-guard call sites, mean 1.2, max 3 per body; composed reads such as firm_pulse repeat it 5 times in one call). This is a recorded rule, not an oversight (0000_init.sql:137-140; CLAUDE.md rule 5), and the service role and the operator need the argument. current_org_id() is called by no application code but by four SQL functions for audit attribution. The cost of the repeated lookups was not measured (track_functions is off).
From scratch: One current_firm() read from a transaction-local setting the server sets after verifying the session; no function takes the firm as an argument; role checks read the same settings.

### security-and-invariants-5 · Policies and read functions call a definer function per row
(performance · impact medium · effort medium · removal candidate: no · corrected)
No policy is written so its check runs once per query: of 315 policies, 167 call is_org_member(org_id) per row, 70 is_superadmin() and 30 finance_reads(org_id) (five definer functions, three to four queries per row); none uses (select fn()). This cost falls on direct table reads only. Read functions mostly check membership once per call: 106 bodies contain is_org_member(alias.org_id), about 98 as a one-time guard on a fetched record and only 3 as a row filter. Cheap at 30 cases, linear in rows read through the table API.
From scratch: One generated policy per firm table: org_id = (select current_firm()), an initplan evaluated once per query; finer rules (finance level) as a second setting, not a per-row function chain.

### security-and-invariants-6 · 231 triggers and 268 function checks for one support-session rule
(waste · impact low · effort medium · removal candidate: yes · corrected)
The support-session fence has three layers: a statement trigger on 231 of 313 tables (231 of 472 triggers, added per migration in 109 files), a check in 267 function bodies (about 233 write fences, 34 read restrictions), and 52 cookie checks in TypeScript, which guard service-role work the database cannot see and are not redundant. No guarded table is writable directly by authenticated, so the trigger only backs functions; about 22 (client_link_*, pax_link_*, vacancy_apply and others) rely on it alone and need their own check before it can go. It fires on service-role writes to those tables where it can never refuse; that cost is unmeasured, and the saving is mainly maintenance.
From scratch: The server opens a support session's transaction as READ ONLY; Postgres refuses every write with no trigger and no per-function line. The never-expires rule stays: the session id is fenced for good.

### security-and-invariants-7 · The TypeScript support-visit check is a cookie the visitor controls
(risk · impact low · effort small · removal candidate: no · corrected)
isSupportVisit() only tests the presence of a non-httpOnly marker cookie. In about 7 of the 11 files that hold both it and the service client, it is the only support-visit check before service-role work (refreshSignature, refreshTemplates, renewTestChatLink, askCaseOnboarding, and the token pages of the client link, the agency link and the vacancy application); in the other 4 a database function under the person's session refuses the visit first. Bypassing it means moving the support token into the normal session cookie, and the middleware's second-factor gate then stops that session when the visited person has a verified factor. Only an operator who passed the second factor can be in that position; not exploited, a reading of the code.
From scratch: The support flag is derived on the server from the verified session id against impersonation_sessions, once per request, and carried in the transaction settings; no cookie decides it.

### security-and-invariants-8 · Audit events can be invented by a member, and 38 are written after the fact
(quality · impact medium · effort small · removal candidate: no · corrected)
Any member may insert any audit event for their own firm under their own id through the table API. The database stamps it as a person's, so events of the system, the AI or a client cannot be forged, but an act a person invents for themself is indistinguishable from one a function recorded in their session. 37 TypeScript call sites in 22 files (31 in the operator console, some in browser components) write the event in a separate best-effort round trip that can be lost, while 422 functions write it in the same transaction.
From scratch: No insert grant on audit_events for any session role; every mutation is a function or a server transaction that writes its event before commit; actor_type stays derived by trigger.

### security-and-invariants-9 · 437 backend-only functions re-check a role the grant already excludes
(waste · impact low · effort medium · removal candidate: yes · corrected)
1,148 backend-only functions are security definer and 437 of them also test auth.role() in the body (400 as `if auth.role() is distinct from 'service_role' then raise`), a role the grants already exclude. Definer is still needed by the 12 functions that touch connection_secrets and by trigger functions that fire on tables the browser role writes directly (audit_record_version, guard_superadmin_flag, guard_impersonation_readonly, stamp_audit_actor_type, set_blog_comment_author; 152 of the 1,148 are trigger functions). Six more read auth.users and three storage.*, where service_role's own grants are Supabase's and were not verified. The removable part is the body check and the definer flag on the rest, which is tidiness: no measured cost is attached to either.
From scratch: One server role; backend work is plain SQL or invoker functions; definer rights only where a table is closed to the server role itself (the vault).

### security-and-invariants-10 · Two helper functions answer without a caller check
(risk · impact low · effort small · removal candidate: no · confirmed)
file_is_receipt(uuid) tells any signed-in person whether any firm's file id is a receipt, and validate_coupon(text) lets any signed-in account probe coupon codes with no limit. Neither exposes firm data; both are the only exposed id- or code-taking functions found with no caller check among 708.
From scratch: Helpers that are not entry points get no grant to a session role; a code lookup is rate-limited at the server.

### security-and-invariants-11 · What is well built and must be kept as it is
(quality · impact high · effort small · removal candidate: no · confirmed)
Default-deny privileges with a catalog test, the vault, tokens stored as hashes with limits in SQL, begin-under-the-person then record-by-the-backend around vendor calls, search_path on every definer function, file bytes with no storage policy, and two firms in the tests are strong and should survive a redesign unchanged.
From scratch: Carry these over unchanged; turn the per-function refusal tests into one generated two-firm test over the catalog plus the existing allowlist scan.

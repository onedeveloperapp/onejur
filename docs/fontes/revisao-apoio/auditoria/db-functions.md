# Database functions: where the logic lives (db-functions)

Read on 2026-12-08 from `packages/db/migrations` (378 files on disk, 2 of them uncommitted) and the dumps in `review/db` and `review/code`. Nothing was run against the database. Every count below was made by parsing all `create [or replace] function` statements of the migrations in memory (2,706 definitions, 2,051 names; the 2 live names with no definition are `jsonb_merge_agg`, an aggregate, and Supabase's `rls_auto_enable`) and crossing them with `functions.json`, `triggers.json`, `rpc_calls.json` and every quoted name in the TypeScript (comments stripped, tests apart).

## 1. What exists

| | |
|---|---|
| Functions | 2,057 (2,053 names): PL/pgSQL 1,479, SQL 577; `security definer` 1,857; 3.26 MB of source |
| Schema | all in `public`, the one schema PostgREST exposes (no `create schema` in any migration) |
| Carry `set search_path` | 1,975 of 2,051 |
| SQL functions PostgreSQL may inline (no definer, no `SET`) | 67 of 575 |
| Named by the app's code (the database API in fact) | 1,172 |
| Trigger functions | 178 in use, for 472 triggers |
| Internal (called only from SQL, policies, checks) | 703 |
| Ever called by RPC since 2026-10-21 | 533 |

### Taxonomy (question 1)

Method: return type, volatility, grants and name patterns from `functions.json`, the body of the latest definition, and whether the code names the function; then I read 25 to 30 names of each class and the bodies quoted in this report. The borders between classes 2, 4b and 4c are approximate (about 5%).

| Class | n | PL/pgSQL | Exposed to authenticated/anon | Named in TS | Ran by RPC | kB |
|---|---|---|---|---|---|---|
| 1 Read model for a screen (7 pulses included) | 244 | 191 | 182 | 244 | 175 | 527 |
| 2 Write command (a person's, a token page's, a worker's result) | 683 | 679 | 403 | 683 | 188 | 1,490 |
| 3 Claim or queue for a sweep (`claim_`, `reserve_`, `_owed`, `_due`, `expire_`, `settle_`) | 194 | 152 | 0 | 165 | 123 | 336 |
| 4 Predicate or scalar helper | 380 | 52 | 55 | 53 | 16 | 195 |
| 4b Internal read helper (jsonb or set) | 113 | 29 | 10 | 0 | 1 | 153 |
| 4c Internal write procedure | 109 | 101 | 1 | 0 | 0 | 187 |
| 5 Trigger function | 180 | 180 | 0 | 0 | 0 | 103 |
| 6 Settings getter | 52 | 1 | 4 | 2 | 2 | 12 |
| 7 Test scaffolding (test court, test chat, test firm) | 35 | 27 | 10 | 26 | 14 | 63 |
| 8 Operator console | 67 | 67 | 67 | 63 | 14 | 122 |

Families worth knowing: `record_*` 107, `pax_*` 79, `client_link_*` 61, `set_*` 59, `claim_*` 52, `save_*` 46, `one_*` 45 (what ONE's agent writes), `chatwoot_*` 29, `reading_*` 29.

## 2. Findings

### F1. Eight hub functions are a census of every feature, so every feature rewrites them
`discard_file` 18 definitions, `case_pulse` 13, `firm_today` 12, `firm_cases` 9, `one_work_acts` 8, `firm_setup_facts` 8, `filing_blocker` 7, `case_standing` 6, `notice_candidates` 6. Each one grew at every definition (bytes, distinct `public.` names):

- `discard_file`: 875 B / 3 relations (0018) to 4,353 B / 22 (0387). Its body is a hand-kept list of `or exists (select 1 from <table> where file_id = ...)` (`0387_content_arts.sql:620-700`). It exists because the foreign keys to `files` are missing or `on delete set null` (29 references: `0131:421`, `0140:51-52`, `0258:37-38`, `0322:167`, `0387:67`), so the database cannot refuse the delete itself. With `on delete restrict` the function is ten lines for ever.
- `case_pulse`: 5.7 kB / 32 relations (0096) to 12.6 kB / 60 (0352). About 50 subqueries, most `md5(string_agg(t::text))` over every row of a table of the case (`0352_meetings_agenda_waits.sql:404-540`). A table a card reads must be added by hand; 0298 exists because an audit found nine tables and one state the screen read that never moved the mark (`0298:7-9`).
- `firm_today`: 2.2 kB / 9 (0020) to 11 kB / 39 (0316): one count per feature (`0316:258`). After 0038 the pattern changed to a new `firm_*_attention` function and a new round trip per feature: the home's page names 19 functions (`inicio/page.tsx`).
- `one_work_acts`: a `union all` of 40 branches that infers what ONE did from the state of the tables of every feature (`0357_one_work_retomadas.sql:18`), 17.5 kB, rewritten whole to add one branch.

Cause, stated by the project itself: "computed from the facts on every call, with nothing stored" (`packages/db/README.md:33`). A registry kept as code inside one function must be edited by whoever adds a member. 249 of the 378 migrations redefine a function an older one created; 655 redefinitions in all; 5.59 MB of function bodies were written for 3.27 MB alive (41% of all function text was a rewrite). The cost in defects is on record: 0380 redefined `deadline_import_line` from 0354's text and lost 0360's branch; 0382 exists to put it back (`0382:1-16`).

### F2. Derived state is recomputed at every read, in SQL, row by row
`case_standing` (`0364_general_first_cases.sql:1135`, 29.8 kB, one statement of materialized CTEs) says who holds each case and why. It reaches 60 functions and 60 tables, with 16 call sites of scalar helpers per case row (`case_asks_contact`, `case_chat_data`, `case_required_documents`, `filing_blocker`, `wait_owner` x7 ...). `firm_cases`, `firm_case_stock`, `firm_case_board`, the weekly digest and `firm_pulse` all run it (call depth 8 to 9). Measured by the host audit: `firm_case_stock` about 1 s for 24 cases. The cost is O(cases x features), and none of those helpers can be folded into the outer plan (F5). On a host ten times faster this still is seconds for a firm with a few thousand cases: a design limit, not a host limit.

### F3. A pulse is the hash of the reads, so the "light question" costs what the screen costs
`firm_pulse` (`0388_home_follows_content.sql:10-30`) is `md5(firm_today || firm_pending || firm_case_journey || firm_publication_acks || firm_team_waits || ...)`: it reruns the home's heaviest reads (means 452, 352, 677 ms in `rpc_calls.json`) and reaches 52 functions, 58 tables and 22 settings reads, every 20 s per open home. `case_pulse` casts every row of about 50 tables to text every 1.5 to 2 s. The code's comment supposes 10 ms (`apps/web/src/lib/cases/pulse.ts`). Seven pulse functions follow the pattern. Meanwhile ten `case_row_wakes_advance` triggers already fire on the case's tables: the mechanism that could bump one counter exists.

### F4. Everything is in the exposed schema; the browser calls 22 functions
- Through the browser client (`@flyee/auth/client`): 22 function names (7 pulses, `org_entitlements`, `track_product_event`, invitations, billing, 9 of the operator consoles) and 25 tables, in 50 files.
- Exposed to `authenticated` or `anon`: 731 names. 669 are named by the code, nearly all from server actions with the person's session, which is why the grant is needed. The list `exposed-not-called-from-code.json` (147) overstates: I classified all 147: 92 are called through wrappers the facts script could not read (`rpc(service, "x")`, `call("x")`, the name on the next line: `lib/cases/fees-actions.ts:128`, `lib/finance/actions.ts:498`), 13 are used by RLS policies, 5 by check constraints, 21 are reached only from definer functions (the grant is not needed), 16 are dead.
- So the grants are disciplined (about 36 of 731 could lose theirs). What is wrong is the placement: 703 internal helpers and 178 trigger functions sit in `public`, and PostgREST's schema cache describes every function of an exposed schema whatever its grants (PostgREST's documented behaviour; not verified on this instance). Its last load took 77.8 s. Only 1,172 of 2,057 are ever asked for by name, and 22 by a browser.

### F5. Helpers are written so the planner can never fold them
A SQL function is inlined only when it is not `security definer` and has no `SET` clause. 1,857 functions are definer and 1,975 carry `set search_path`, 52 of them pure helpers that touch no table and no `auth.` (validators, words, formatters). So each of the 380 predicates is a real call with its own executor, and PostgreSQL 17 plans a non-inlined SQL function again at every calling statement. Example in the home's read: `firm_today` filters conversations with `public.wa_window_open(c.last_inbound_at) and public.wa_window_closes_at(...)` (`0316:304-305`); each is a definer SQL function that calls `public.wa_setting(...)`, which reads `platform_settings` (`0019_whatsapp.sql:405-428`): four nested executions per row for what is `last_inbound_at > now() - interval`. `wa_window_open` has 26 callers. 42 functions are thin wrappers over another function; call depth reaches 9.

### F6. One family of functions per queue, polled empty
194 queue functions (52 `claim_*`, 21 `reserve_*`, the `_owed`/`_due` reads) plus their `record_*`, `release_*`, `retry_*` companions; each re-implements the lease (`*_claimed_at`, attempts, give up) on its own table's columns (`0029_drafts.sql:2657`, `0300_letterhead_paper.sql:173`). 940,909 of the 1,058,343 service-role function calls (89%) were to these, 27,105 s of the 67,741 s of function time (40%), for 5 firms. The polling belongs to the sweeps' auditor; the function design is mine: no shared queue primitive, so each new kind of work adds 3 to 5 functions and one poll.

### F7. Rules written on both sides (question 2)
The decision rules the project names are where it says: forum (`packages/rules/src/forum.ts:105`), the count of a deadline (`claim_deadline_counts` hands the work to TS and `record_deadline_count` stores it), proceedings (`proceedings.ts:93`), qualification (`qualification.ts:142`, the database only checks the stored shape, `0147:38`). That pattern is right. The twins:

| Rule | SQL | TypeScript | Kept together by |
|---|---|---|---|
| Who holds a case and why | `case_standing`, `0364:1135`, 29.8 kB | `caseNow`, `lib/cases/now.ts` (1,612 lines), `caseMissing`, `caseHolder` | `standing.db.test.ts`; `standing.test.ts` parses the migration's text |
| A case stagnated | `firm_cases`, `0364:435` | `packages/rules/src/stock.ts:10` ("the database writes the same rule") | a roundtrip test |
| A judgment homologates a settlement | `reading_homologates_settlement`, `0213:52` | `packages/rules/src/judgment.ts:96` | a comment |
| Minor on a day | `person_minor` `0133:55`, `case_party_is_minor` `0025:562`, `pax_is_minor` `0070:480`, inline in `case_standing` | `isMinorOn`, `packages/rules/src/person.ts:34` | nothing; the four SQL forms treat a missing birth date differently |
| CPF check digits | `cpf_is_valid` `0022:66` | `isValidCpf` `packages/fields/src/index.ts:29`, `cpfChecks` `packages/psc/src/certificate.ts:65` | nothing |
| CNJ number | `cnj_is_valid` `0022:105`, `cnj_formatted` | `packages/rules/src/cnj.ts:38-66` | nothing |
| WhatsApp 24-hour window | `wa_window_open` `0019:405` (a setting) | `isWindowOpen` `packages/whatsapp/src/rules.ts:13` (`SERVICE_WINDOW_MS`, a constant) | nothing |

Rules that live in SQL only, against engineering rule 1 (testable only with a database): what keeps a lawsuit from being filed (`filing_blocker`, `free_justice_blocker`, `piece_filing_blocker`, `residence_declaration_blocker`), and the 29 `reading_*` functions that check with regular expressions what the AI read of a publication (`0040:1548-1608`). 322 functions hold regular expressions; 115 hold Portuguese sentences for people (`0029:2473`), outside the message catalog.

### F8. Settings getters (question 6)
52 getters (29 named `*_setting`, the rest such as `address_proof_months`, `extension_minimum_version`), each a definer SQL function that reads one row of `platform_settings` (62 rows) (`0028_publications.sql:70`). 468 call sites in 269 functions; another 105 functions read the table inline. Per read, transitively: `firm_pulse` 22 sites, `case_notices` 19, `reserve_client_notices` 24, `firm_cases` 13, `firm_today` 12. 139 functions read them once into a variable (cheap); 48 use a getter inside a query predicate, where it may run per row. Each call is a separate executor start and plan. Individually small (not timed); it is a multiplier of 10 to 25 extra statements per read that one `knobs` CTE removes, as `case_standing` already does (`0364:1146-1156`). Keep that pattern.

### F9. Memory per connection (question 7)
The home's page names 19 functions; their closure is 119 functions (21 PL/pgSQL, 98 SQL), 178 kB of SQL, and 123 of the 313 tables. That matches the measured 17 compiled functions and 148 cached plans, and explains the 8.3 MB of catalog cache: one page view makes the connection load the descriptors of 39% of the tables and their indexes (995 indexes, 3.2 per table). What inflates it:
1. Breadth: reads that census the schema (F1 to F3). `case_pulse` alone names 69 tables.
2. PL/pgSQL keeps one plan per statement and per expression for the life of the connection: 25,377 statements and about 15,400 assignments and conditions in the 1,479 functions. A connection that serves the clock (123 queue functions ran) keeps far more than the home's 148 (estimate, not measured).
3. `%rowtype` in 765 functions and `select * into` in 641, over tables of up to 62 columns.
4. 346 PL/pgSQL functions have no loop and no write; many are PL/pgSQL only to raise the guard before one `return (select ...)` (`0393_site_pulse.sql:13-45`).
Ten pooled connections at 18 MB are 180 MB of a 426 MB host. On 2 GB this is noise: the size is host-bound, the breadth is design.

### F10. Triggers as a second program
178 trigger functions, 169 used by one trigger each: business reactions (`approvals_apply_draft`, `proceedings_withdraw_drafts`, `publications_judgment_session`). `proceedings` has 20 triggers, `approvals` 13. 231 of the 472 triggers are `guard_impersonation_readonly`, one per table, each write running a definer lookup (`0009_impersonation.sql:94`).

### F11. Dead functions (question 5)
Of the 280 candidates: 132 are called from TypeScript through wrappers, 108 from another live function (one through `execute` after `to_regprocedure`, `0387:159-163`), 13 from a policy, a check constraint, an aggregate or a trigger on `auth.users`, 27 are dead: **9.6%**. Checked by an automatic pass over all 280 and by hand on 47 spread over the list (6 dead, 12.8%). Over the whole population: 28 orphans, 1.4%, 29 kB. Kinds:
- operator setters with no console: `admin_save_psc_provider`, `admin_set_airline`, `admin_set_court_system_files`;
- the previous product's billing and consent: `org_has_entitlement`, `purchase_attribution_is_paid`, `revoke_grant_for_invoice`, `current_consent_terms`, `publish_consent_term`, `impersonation_active`;
- superseded: `lead_followups_owed` and `one_lead_followup` (0356), `record_ai_spend`, `firm_has_module`, `firm_module_conversations`, `firm_partner_counts`, `market_profile`, `firm_content_art` and `content_art_json`, `notice_optin_wording` and `phone_formatted`, `deadline_needs_review`, `case_draft_blocker`, `firm_has_signature_account`, `revoke_document`, `seed_test_trips`;
- run once by their own migration and left: `keep_filings_let_go`, `reopen_cut_triage`, `reopen_unsure_triage`.
The inflation is elsewhere: **644 of the 1,172 functions the code can call never ran once** in the statistics since 2026-10-21 (424 of the 669 exposed ones). The statistics evicted entries 130 times, so read it as "at most". 197 functions (319 kB) are named after features whose tables are all empty (finance, payroll, money, fees, hiring, newsletter, blog, help, coupons). They are built, not dead; they are compiled, cached, tested and redefined all the same.

## 3. What is well built and stays
- Write commands as one transactional function: guard, write, audit row and case event together (422 functions insert `audit_events` in the same transaction; 740 answer `{ok, code}`).
- Claim-then-send with `for update skip locked` (67 functions) and service-only functions that check `auth.role()` (451).
- `revoke all` and an explicit grant beside every function; `check:db-refs` (0 RPC names in the code missing in the database).
- Decision rules in `packages/rules` with a version, the database storing the outcome and checking its shape (qualification, forum, deadline count).
- Configuration as data in `platform_settings`; the `knobs` CTE.
- Very little truly dead code (1.4%).

## 4. Design or host?
| Design: recurs at any size | Only hurts on the tiny host |
|---|---|
| Hubs every feature rewrites (F1) | 77.8 s of schema-cache load (still proportional to 2,057) |
| Standing and counts derived per read, per row (F2) | 18 MB per connection |
| Pulses that rerun the reads (F3) | The milliseconds of each getter and each plan |
| Internals in the exposed schema (F4); helpers that cannot inline (F5) | |
| A function family and a poll per queue (F6); rules twice (F7) | |

## 5. Starting over

**Where each kind of logic lives**
- Decision and standing rules: pure TypeScript in `packages/rules`, versioned. The worker that already advances a case writes what the rule decided into one row per case (`case_state`: holder, why, step, step_since, what is owed, rule version). Lists, tiles, the stock and "what ONE did" read stored rows. `case_standing`, the 29 `reading_*`, the blockers leave SQL.
- Integrity: constraints. `on delete restrict` to `files`; one SQL validator per format, used by a check constraint, the TS one for the form.
- Change detection: `cases.rev` and `organizations.rev`, bumped by one generic trigger attached to the tables a screen shows. A pulse is a primary-key read of one integer.
- What ONE did: an append-only ledger row written by the command that does the act.
- Queues: one `work` table (kind, subject, due_at, attempts, claimed_at) and four functions (`claim_work(kinds, n)`, `finish_work`, `fail_work`, `work_due()`); what is due by time is still recomputed from the data, answered for all kinds in one call per beat.
- Settings: one function that returns the map, read once per statement.
- Copy: never in SQL; functions answer codes and facts.
- Triggers: invariants only (rev, `updated_at`, row versions). A business reaction is a line of the command or a row of `work`.

**Size (estimates, for the product as it is today)**
| Schema | Kinds | About |
|---|---|---|
| `api` (the only one PostgREST sees) | one read per screen or drawer 110; a person's and a token page's commands 280; operator 40; pulses 2; test 10 | 440 |
| `worker` (the clock over a direct SQL connection, not PostgREST) | queue 4; results of work 110 | 115 |
| `private` | authorization predicates 15, validators 10, domain helpers 45, trigger functions 10, settings 1 | 80 |
| Total | | about 640, against 2,057; about 1.3 MB of source against 3.26 MB |

If the server also read through a pooled SQL connection (the Drizzle mirror exists and one file imports it), `api` would hold only what a browser calls: about 30.

**Conventions that keep it from growing back**
1. Function bodies are repeatable files, one per function (`packages/db/functions/<domain>/<name>.sql`), applied at each deploy; numbered migrations hold tables and data only. A change is a diff of one file, and "the latest definition" needs no search.
2. A feature never edits another feature's function. Whatever enumerates features is data: foreign keys, the `rev` trigger, `work` kinds, ledger kinds, tile rows. CI fails a change that touches a function of another domain's folder.
3. `api` holds only functions the code names, `private` only functions SQL names: `check:db-refs` run in both directions, failing on an orphan.
4. `security definer` only on entry points. Helpers used inside queries are plain SQL with no `SET`, or views; no scalar helper per row in a read.
5. One read per screen; a pulse is one integer; a count is read from stored state.
6. A rule exists once. SQL stores what the versioned TS rule decided; a second implementation fails review.
7. A budget in `harness:check`: functions per schema and per class, raised on purpose, as CLAUDE.md's 3,000 characters are.

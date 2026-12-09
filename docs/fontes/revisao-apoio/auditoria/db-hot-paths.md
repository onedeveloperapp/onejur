# db-hot-paths: the costliest database calls, one by one

Read-only review, 2026-12-08. Sources: the latest SQL of each function in `packages/db/migrations` (file:line given), the callers in `apps/web`, and the facts files (`db/rpc_calls.json`, `db-facts.md`, `host-facts.md`). Nothing was run against the database: every statement about *why* a call is slow that is not a count from the code or a number from the facts is marked as inference.

## 1. Verdict

The 24 functions in scope are 443,425 of the 1,542,967 requests and 37,402 s of the 70,268 s of database execution in the window (53%). They are slow for three software reasons that the tiny host multiplies, and none of them is missing indexes:

1. **Everything is computed on read, from the base tables, by wide functions.** `firm_today` is 31 counts over 24 tables; `case_pulse` hashes every row of 58 tables for one case; `case_standing` is one 29.8 kB SQL statement with 31 CTEs over 21 tables and 13 helper functions that cannot be inlined.
2. **The same answer is computed several times per view and again on a timer.** One home view computes `firm_today`, `firm_pending`, `firm_publication_acks` and `firm_team_waits` three times each, `case_standing` twice and `client_link_reach` five times; then an idle home tab recomputes 25 read models a minute.
3. **The cost is paid per call, not per row.** On this same host a plain table read through PostgREST averages 2 to 20 ms (`profiles` 5.8 ms over 22,504 calls, `product_modules` 2.0 ms, `cases` 7.4 ms, `memberships` 19.9 ms) and a small function 7 to 15 ms (`my_partner` 6.8, `claim_filing_batch` 8.3, `notice_firms` 10.6). The read models average 110 to 1,650 ms, 20 to 500 times more, and the ones that read empty or near-empty tables are as slow as the rest: `firm_hearings` 266 ms over 5,265 calls with **zero** rows in `hearings`; `my_task_attention` 656 ms with 5 rows in `tasks`; `firm_finance_attention` 470 ms with 7 bills and every other finance table empty; `firm_outcome_attention` 231 ms with 4 rows in `lawsuit_facts`.

So the host explains why a bad minute becomes a nine-hour stall; the software explains why a database with 30 cases has any load at all. A bigger host hides this at 30 cases and it returns, as real row work, at a few thousand.

## 2. The functions, one by one

Calls, mean and total are from `db/rpc_calls.json` (window since 2026-10-21; nested calls are not counted). "Alone" is the measure given in the task.

| Function (latest definition) | What it computes and its shape | Who asks, how often | Calls / mean ms / total s | Growth | Maintained state instead? |
|---|---|---|---|---|---|
| `firm_today` (0316:258) | 31 `count(*)` subqueries + 2 `exists` over 24 tables in one `jsonb_build_object`; 8 settings helpers at entry; per-row helpers `publication_owes_deadline`, `publication_owes_hearing`, `hearing_unwarned`, `filing_package_hold`, `deadline_review_reasons_of` | home page (`inicio/page.tsx:152`), header center every 60 s and on every navigation (`pending-actions.ts:45`), and inside `firm_pulse` every 20 s | 8,619 / 452 / 3,895 (alone 100 to 200 ms) | O(open items of the firm), 31 passes | Yes: counts of an attention table |
| `firm_pending` (0053:17) | 5 settings helpers; `client_link_reach(org)`; 5 lists, 3 of them with the same predicate run again for the count | same three callers | 8,549 / 352 / 3,006 | O(cases in intake) + lists | Yes |
| `firm_pulse` (0388:10) | md5 of `firm_today + firm_pending + firm_case_journey + firm_publication_acks + firm_team_waits` recomputed whole | home, first read (`page.tsx:117-119`) then every 20 s, 1.5 to 4 s after an action (`pulse.ts:39-62`) | 1,243 / 392 / 488 (alone 160 to 300) | sum of the five | Yes: one counter row |
| `case_pulse` (0352:404) | md5 over 58 subqueries on 58 tables; 41 of them `string_agg(t::text)` of whole rows (drafts, statements, facts); plus `case_chat_data` and `publication_triage_states` | case screen: every 20 s idle, 2 s while ONE works, 1.5 s for 30 s after an action (`pulse-read.ts:17`) | 10,269 / 372 / 3,823 | O(bytes of the case), grows with its age | Yes: one counter row |
| `case_standing` (0364:1135) | the rule "who has each case": 31 CTEs, 21 tables; per case `case_asks_contact` (1167), `case_required_documents` (1214, a chain of 4 functions), `case_chat_data` (1194); per package `filing_blocker` (1429, itself 5 nested helpers), `filing_channel_of`, `filing_submission_blocker`; `client_link_reach(org)` for the whole firm even for one page (1325-1328) | never by RPC; by `firm_case_stock`, `firm_cases` (twice when a holder or step view is asked) | (nested) | O(open cases) x helpers | Yes: a row per case |
| `firm_case_stock` (0364:942) | `case_standing` of the whole firm, grouped by step and holder | home (`page.tsx`, `readCaseStock`), `/casos`, controladoria | 357 / 1,222 / 436 (alone about 1 s for 24 cases) | as above; my estimate 4 to 6 s at 20,000 cases on a healthy host (3 helper executions a case at 0.05 to 0.1 ms) | Yes: `group by` over case rows |
| `firm_cases` (0364:435) | 10 firm-wide CTEs joined to **every** case of the firm, closed included (641-696); 25 filter counts + 10 numbers over all of them; then the page; then `case_standing` for the page (744) | home (latest 5), `/casos` each page, filter, sort and keystroke of search | 681 / 709 / 483 (alone 100 to 500) | O(all cases ever) per page | Mostly: flags on the case row, counts by index |
| `firm_filing_attention` (0269:208) | signatures by lawyer; failed filings (list + duplicate count); `filing_packages_waiting` called twice, each `filing_blocker` per package | home, center, team settings | 5,512 / 465 / 2,564 | O(ready packages) x blocker tree | Yes |
| `firm_finance_attention` (0332:443) | SQL, 8 aggregates over 7 finance tables; null unless the books are open | home, center, `/financeiro` | 4,605 / 470 / 2,167 | O(open bills, pending lines) | Yes |
| `org_entitlements` (0202:47) | about 8 small statements: free floor, grants, subscription, add-ons, provisional PIX | `getMemberContext` on **every** server request (`member/context.ts:109`), plus a client hook | 18,707 / 112 / 2,098 | O(1) | Yes: changes only at a billing event |
| `firm_hearings` (0251:466) | 4 settings helpers; one CTE of the firm's hearings; 7 counts; a page | `/agenda`; the case page **four times a view** (`hearings/facts.ts:292-295`) | 5,265 / 266 / 1,398 (0 rows) | O(firm's hearings) x4 | For a case: a plain read by `case_id` |
| `firm_deadlines` (0380:181) | materialized open rows with 2 row helpers; 8 counts; a page with 8 correlated lookups a row | `/prazos`; the case page twice a view (`deadlines/facts.ts:370-371`) | 2,617 / 375 / 982 | O(open deadlines) | Partly (stored `urgent_on`) |
| `firm_team` (0003:340) | members + profile + e-mail + OAB + factor | 14 call sites; 2 to 3 per case view (`load-case.ts:316`, `:496`) | 7,382 / 174 / 1,284 | O(members) | Cache per request and per firm |
| `firm_publication_acks` (0104:428) | list + 2 counts on a partial index | home, center, pulse | 5,423 / 197 / 1,069 | O(acks owed) | Yes |
| `firm_outcome_attention` (0130:549) | SQL, 5 lists; `cases_ready_to_close(org)` | home, center | 4,585 / 231 / 1,057 | O(open facts) | Yes |
| `my_task_attention` (0377:70) | SQL, 6 subqueries on `tasks`, `task_card` per row | home, center | 931 / 656 / 611 | O(my open tasks) | Yes |
| `firm_team_waits` (0352:226) | `wa_team_owes(org)`: 3 materialized CTEs (waits, pending answers joined to `ai_runs`, meetings) | home, center, pulse, summary | 806 / 677 / 546 | O(open conversations) | Yes |
| `firm_one_work` (0362:834) | `one_work_acts`: **39 `union all`** (40 selects) over 35 tables for up to 24 months (0357:18-327) | home (the month's line), `/numeros` | 226 / 1,654 / 374 | O(everything that happened in the period) | Yes: an append-only ledger |
| `case_notices` (0088:196) | 4 lists; `notice_candidates(org, case)`, the 20.9 kB rule of what is due | case page | 1,220 / 1,039 / 1,268 | O(case) through a firm-wide rule | Partly |
| `case_document_needs` (0177:165) | `case_required_documents` -> `case_problem_documents` -> `case_module_manifest` -> `module_manifest`, + `case_dispensables` | case page | 610 / 689 / 420 | O(1) | Yes: frozen at the case's version |
| `reserve_client_notices` (0351:546) | advisory lock; `notice_candidates(org, null)` whole firm; a row loop | the clock, once a firm a beat (`notices/work.ts:34`) | 20,706 / 125 / 2,580, for **1** row in `client_notices` | O(firm) x firms x 288 beats a day | Keep the recompute, make it one set query |
| `claim_letterhead_paper` (0300:173) | 1 update + 1 locked select on `firm_brands` | VPS converter, every 5 s (`clock/conversor.ts:16`) | 195,186 / 15 / 2,833 | O(1) x 17,280 a day | Poll less; wake on demand |
| `claim_court_login_check` (0268:135) | an 8-condition join on `connections` | VPS browser, every 10 s (`court-browser/worker.ts:49`) | 118,335 / 15 / 1,803 | O(1) x 8,640 a day | same |
| `record_market_day` (0250:160) | a write: a row loop with a savepoint, an `exists` and an upsert per decision | the market sweep | 18,194 / 79 / 1,439 | O(decisions of the day) | n/a (set-based insert would do) |
| `filing_access_owed` (0304:90) | SQL, 5-table join, 4 anti-joins, 2 row helpers | sweep, each beat | 3,397 / 230 / 780 | O(ready packages x lawyers) | Partly |

## 3. Findings

**F1. The pulses recompute what they are supposed to avoid reading.** `pulse.ts:43` says the pulse is "one light question to the database (about ten milliseconds for the fullest case)". `case_pulse` is 58 subqueries, 41 of them the text of whole rows, measured at 372 ms mean; `firm_pulse` runs five complete read models and throws the result away but for an md5. An open case screen while ONE works costs 30 x 372 ms = 11 s of database execution a minute (19% of a core, from the means); every stamp change then re-reads the page (`router.refresh`, at least 21 RPCs and 29 table reads in `load-case.ts` alone). The mechanism for a cheap mark already exists in small: the trigger `case_row_wakes_advance` on 10 tables stamps `case_advances.woken_at` (`wake_case_advance`, 0039:218).

**F2. The header center is the largest reader, not the home.** `pending-center.tsx:111-120` reads on every change of `pathname`, every 60 s and on every return to the tab; each read is a server action (`pending-actions.ts:43-78`) that rebuilds the member context (3 table reads + `org_entitlements`) and fires 12 parallel reads, 10 of them in the table above. `firm_today` has 8,619 calls against 1,243 of `firm_pulse`, which every home load asks first: at least 85% of `firm_today`'s calls come from the center (a bound that holds from 2026-11-05, when the pulse was added; the window starts on 2026-10-21, so it is an estimate). The ten center functions total 15,966 s, 43% of all `authenticated` execution (36,791 s). On `/inicio` the center re-reads what the page read a moment before.

**F3. One home view computes the same things three to five times.** Verified in code: `firm_pulse` first and alone (`page.tsx:117-119`), then 29 reads at once (`page.tsx:151-235`) that include again `firm_today`, `firm_pending`, `firm_publication_acks`, `firm_team_waits`; then the center, a third time. `case_standing` runs in `firm_case_stock` (0364:976) and in `firm_cases` (0364:744); `client_link_reach(org)` runs in each `firm_pending` (0053:44) and each `case_standing` (0364:1328): five times. Sum of the means of the 19 RPCs of one home view: about 18 s of database execution, plus 4.4 s for the center. That is the "6 to 36 s" of `host-facts.md`.

**F4. An idle tab is a steady load.** Home open and untouched: 3 `firm_pulse` + 1 center a minute = about 19 PostgREST requests and 25 read models, 5.6 s of execution a minute by the means (9% of a core per tab). Any other dashboard page: the center alone, about 16 requests and 4.4 s a minute. With 5 users this is what keeps a 426 MB host busy while "nearly idle".

**F5. The rule of who has a case exists twice and its SQL twin is the costliest object.** `case_standing` (29.8 kB, the longest function of 2,057) repeats in SQL the rule the case screen computes in TypeScript (`lib/cases/now.ts`, 1,612 lines); `ARCHITECTURE.md:89` says a test compares them case by case. It is `language sql` with `security definer` and `set search_path`, so on PostgreSQL 17 it is parsed and planned on every call and never inlined (inference from PostgreSQL's rules, not measured), and so are the 13 helpers it calls (1,857 of the 2,057 functions are `security definer`). `firm_case_stock`, which is little more than this function, takes about 1 s alone for 24 cases.

**F6. Lists are paged after the whole firm is computed.** `firm_cases` builds 10 firm-wide aggregates and flags every case of the firm, closed ones included, counts 25 filters and 10 numbers over them, and only then cuts the page (0364:641-745). The home asks it for 5 rows. `firm_hearings` and `firm_deadlines` do the same for one case: the case page calls `firm_hearings` four times, each computing the same counts for a different view of the same handful of rows.

**F7. A report is rebuilt from 35 tables on each view.** `firm_one_work` (1,654 ms mean) unions 40 selects; the home calls it for one line of text. Its neighbours on the home, outside my list, are worse per call: `firm_one_timeline` 3,942 ms (38 calls), `firm_home_numbers` 2,483 ms (42).

**F8. Per-connection memory of these functions is what overcommits the host (inference from the facts).** `host-facts.md`: a connection grows from 1.5 MB to 18 MB after the home's reads once (catalog cache 8.3 MB, 148 plans, 17 compiled functions). Ten pooled connections x 18 MB = 180 MB beside 224 to 287 MB of `shared_buffers` on a 426 MB machine, before the case screen and the 82 claim and owed functions of the sweeps add their own plans to the same pool. The same footprint is the cold-start cost of a fresh connection: the first home on it builds 16.5 MB of catalog entries and plans (`publications` alone has 20 indexes the planner must open). How long PostgREST keeps a connection was not verified.

**F9. Four VPS polls are 28% of all requests.** `claim_letterhead_paper` (5 s), `claim_court_login_check` and `claim_filing_batch` (10 s), `claim_content_art` (5 s): 434,564 of 1,542,967 requests and 6,756 s (9.6%), for queues that are almost always empty (1 row in `firm_brands`, 2 in `lawyer_filing_ways`). 195,186 calls in 12 days is one every 5.3 s, around the clock.

**F10. `org_entitlements` is recomputed on every server request** (18,707 calls, 2,098 s) though it changes only when a subscription, a grant or a provisional window changes.

**F11. Settings are read through one function call per number.** `firm_today` calls 8 `*_setting` helpers, `firm_pending` 5, `case_standing` 8, `firm_hearings` 4; each is a non-inlinable SQL function over `platform_settings`. `deadline_review_reasons_of` calls `deadlines_setting` once per deadline row (0034:1440).

**F12. Lists and their totals are written twice.** `firm_pending`, `firm_filing_attention` and `firm_publication_acks` compute each list and then the same predicate again for its count (`filing_packages_waiting(org)` is called twice, 0269:283-297).

## 4. The pattern, stated once

- **Computed on read versus maintained on write.** Nothing in scope reads a stored answer. Yet the base tables already hold maintained state where somebody needed it: `publications.ack_owed`, `review_due`, `cancel_pending`; `proceeding_tracking.unseen_count`; `wa_conversations.last_message_*`; `case_advances.waiting / woken_at`; `deadlines.revision` against `computed_revision`. The read models ignore that precedent and re-derive.
- **A function call per row inside a set query.** `case_asks_contact(k.id)`, `case_required_documents(k.id)`, `filing_blocker(f.proceeding_id)`, `publication_owes_deadline(p.id)`, `task_card(t)`: each a `security definer` SQL function, so each row starts an executor and each query plans the helper again. Two helpers are done right and should be the model: `deadline_urgent_on` and `wait_owner` are plain `immutable` SQL, which the planner inlines.
- **The same sub-result several times per request**, by functions that cannot see each other because each arrives as its own HTTPS request and transaction: F3.
- **Change detection by recomputation**: F1.
- **Polling for work instead of being told**: F2, F4, F9.

## 5. Quick wins that need no redesign

| # | Change | Expected gain | Sure? |
|---|---|---|---|
| Q1 | `case_pulse` reads a counter: a `case_marks(case_id, rev)` row bumped by one generic trigger on the tables the screen reads (extend `case_row_wakes_advance` from 10 tables) | 372 ms -> the 8 to 15 ms floor of a small function here; about 3,700 s of 3,823 s | High on the gain; medium effort (every table of the screen must carry the trigger, or 0298's bug returns) |
| Q2 | `firm_pulse` the same way (`firm_marks(org_id, rev)`), or at least stop calling the five models inside it | 392 ms -> about 10 ms; removes 15 read models a minute per open home | High |
| Q3 | Header center: poll one number (the firm's mark, or a count) and read the groups only when it changed or the panel opens; no read on `pathname` change; on `/inicio` take the page's data | removes about 90% of the calls of ten functions, up to about 14,000 s of the window's 15,966 s | High |
| Q4 | Home: one function returns the mark and the four models `firm_pulse` already computed; drop the four repeated reads | 4 of 30 requests and one sequential round trip (150 to 400 ms of wall time) | High |
| Q5 | Case page: `firm_hearings` and `firm_deadlines` once each (or a read by `case_id`); `firm_team` once per request through React `cache` | 4 of about 50 requests; about 75% of `firm_hearings` time | High |
| Q6 | `org_entitlements` cached per firm with a tag invalidated by the billing webhook and the operator's grant | about 18,000 calls | Medium (needs the expiry of grants and PIX windows as the cache's limit) |
| Q7 | VPS loops: idle 60 s and a wake from the app when it enqueues, or one `work_waiting()` call for the four queues | 28% of all requests, 9.6% of execution | High |
| Q8 | Settings read once per function as one jsonb; pass `max_attempts` into `deadline_review_reasons_of` | 5 to 15% of each call (estimate) | Low to medium |
| Q9 | `firm_cases` for the home: a `limit 5` read of `cases` by `cases_org_idx` + `case_standing` for those ids, without the 35 counts | most of 709 ms on the home | Medium |
| Q10 | First measure: `EXPLAIN (ANALYZE, BUFFERS)` of `case_standing` and `firm_today`, and `pg_stat_statements.track_planning = on` for a day, to split planning from execution | decides whether Q8 and a `plpgsql` wrapper for the SQL functions are worth doing | n/a |

No index is proposed: the predicates of `firm_today` already have partial indexes (`case_documents_review_idx`, `publications_inbox_idx`, `deadlines_open_idx`, `approvals_queue_idx`, `client_links_finished_idx`). Two gaps matter only at volume: `signature_envelopes` and `proceedings` have no index that starts with `org_id` and a status.

## 6. What is well built and stays

- Authorization inside every function (`auth.uid()`, `is_org_member`), explicit grants, helpers revoked from the API roles.
- The partial indexes, one per counted predicate; `for update skip locked` claims; idempotent sweeps.
- One rule for who has a case, used by every screen (the idea of `case_standing`), and the test that proves the two implementations agree.
- `firm_deadlines`' shape (open rows materialized once, counts taken from them) is the right way to write a computed list.
- The pulse design in the browser (`useLiveRead`: slower when idle, never when hidden, the mark read before the rows). Only what the mark costs is wrong.
- Failures said as failures (`unavailable`, never "nothing waits").

## 7. Starting over: the read model

Constraints kept: firm isolation by RLS, rules as tested pure code, idempotent jobs, an audit event per mutation.

1. **`case_state`, one row per case**: `org_id, case_id, holder, why, step, step_since, flags (to_review, client_finished, court_moved...), next_change_at, rev`. Written by the one place that already looks at a case after every change, ONE's advance (`case_advances.woken_at` -> `advance_case_steps`), using the TypeScript rule (`caseNow`), which then is the only implementation: the 29.8 kB SQL twin goes, or stays as a nightly reconciler. Indexes `(org_id, step)`, `(org_id, holder)`, `(org_id, updated_at desc)`. The stock is a `group by`, the list an index range, the filter counts a second `group by`.
2. **`firm_attention`, one row per thing that waits for a person**: `org_id, kind, subject_type, subject_id, case_id, since, due_at, for_function, for_user`. Inserted and deleted in the same transaction as the fact that creates or settles it (the command functions exist: `save_hearing`, `apply_document_check`, `decide_approval`...). `firm_today`, `firm_pending`, the eight `*_attention` functions and the header's badge become one query: `select kind, count(*), min(since), min(due_at) from firm_attention where org_id = $1 group by kind`, and one more for the lines of the open group.
3. **`firm_marks(org_id, rev)` and `case_marks(case_id, rev)`** bumped by the same writes. A pulse is a primary-key read; with Supabase Realtime on those two tables it is no request at all.
4. **`one_work_ledger`** appended when ONE acts (the audit event is already written there), with a monthly rollup: `firm_one_work`, the timeline and the home's numbers read it.
5. **Entitlements** as a column of the firm, rewritten at billing events, with `valid_until`.
6. **One read per screen**: the home asks one function (or one SQL batch over a direct connection) and gets marks, attention, stock and the latest cases in one transaction.

**What stays computed on read, and why.** Anything relative to *now* (overdue, due soon, late after N minutes, the 24-hour window): stored as instants (`due_at`, `next_change_at`) and compared in the query, never as booleans that a clock would have to flip. What depends on the viewer (their function, whether they read the books). Search and free filters, over `case_state`. The case screen itself: one case is bounded, so it can be read from the base tables, in one call. Rare reports over free periods, from the ledger.

**Estimates** (mine, from the calibration in section 1): a home view goes from about 30 requests and about 18 s of summed execution to 1 to 3 requests and 20 to 60 ms on this host, single-digit milliseconds on a sized one; an idle tab from about 19 requests a minute to 3 primary-key reads or none; per-connection state from 18 MB to about 2 MB because the wide functions and their 148 plans are gone. The price is on the write side: each command touches one or two more rows, and drift must be watched: keep `rev / computed_rev` as `deadlines` does, and a sweep that recomputes a sample and compares.

## 8. Design or host

- **Host only**: the absolute milliseconds of simple calls (`org_entitlements` at 112 ms, `firm_team` at 174 ms), the 8 s cancellations, the stall.
- **Design, at any size**: F1 to F7, F9, F10. They multiply requests and work by constants (3 to 5 per view, 25 models a minute per tab) and by the firm's size (F5, F6, F7).
- **Design that the host exposes early**: F8.

## 9. Not verified

- The split between planning, cold catalog and execution inside each call (no `EXPLAIN`, `track_planning` off). Q10 measures it.
- How long PostgREST keeps a pooled connection, and so how often the cold-start cost of F8 is paid.
- Why `firm_cases` alone (0.1 to 0.5 s) is cheaper than `firm_case_stock` alone (about 1 s) when both run `case_standing` over nearly the same 24 cases.
- The growth figures at 20,000 cases are estimates from the shape of the SQL, not measurements.

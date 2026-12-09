# Background work: the clock, the sweeps and the workers

Scope: `apps/web/src/lib/jobs/*`, every sweep in `registry.ts`, `apps/web/clock/*`, `packages/jobs`, `packages/backup`, the DJEN and market captures, the `claim_*` functions. Read-only review of the tree as it is on disk on 2026-12-08. Numbers come from `db/rpc_calls.json` (pg_stat_statements since 2026-10-21, 48 days) unless marked "estimate".

## 1. What exists

- **105 sweeps** declared beside their code and listed in `lib/jobs/registry.ts` (58 imports): 45 every 5 min, 14 every 10, 13 every 15, 9 every 30, 7 hourly, 17 daily (count of `when:` in `lib` and `modules`, tests apart). 55 carry `whileUsed: true`. That is **16,841 sweep runs a day** (45x288 + 14x144 + 13x96 + 9x48 + 7x24 + 17).
- **One clock** (`clock/main.ts`), a Node process on the VPS that imports `SWEEPS` and runs the code itself. No route on Vercel is called: each sweep talks to PostgREST with the service role, one HTTPS request per `.rpc()`.
- **Three more always-on loops** on the VPS, each a process of its own: `conversor.ts` (every 5 s), `navegador.ts` (every 10 s, two calls, plus a beat mark every 60 s), `artes.ts` (every 5 s).
- **`soon()`** (`lib/jobs/soon.ts`): Next's `after()`, 64 call sites in 54 files, the fast path after a person's action.
- **`sweepWhileUsed()`** (`lib/jobs/while-used.ts`): a round of the 55 `whileUsed` sweeps on the web host when `clock_beat` is older than 15 minutes; called from 7 places (the dashboard layout, the pending center, the client's link and others).
- **In the database**: 52 `claim_*` functions, 30 `*_owed`, 27 `*_due`, 21 `reserve_*` (names in `db/functions.json`). Every kind of work has its own queue, made of state columns on a domain table plus its own claim function with its own stale rule. 64 migrations use `skip locked` (93 times).

History in `packages/jobs/README.md`: (1) one Inngest function and cron per work, about 15 thousand executions a day, free quota gone on day 4 of November; (2) one Inngest tick calling Vercel, which ate the Hobby plan's CPU; (3) the clock on the VPS. **The polling changed host three times; its volume never changed** (15 thousand then, 16.8 thousand sweep runs now).

## 2. The headline number

Service role: **1,223,297 requests, 33,216 s** of database time. Signed-in users: 313,044 requests, 36,791 s. Split of the service role's requests by function name (my classification, pattern in the appendix):

| what | requests | share | db time |
|---|---|---|---|
| The three VPS loops (`claim_letterhead_paper`, `claim_court_login_check`, `claim_filing_batch`, `claim_content_art`) | 434,564 | 35.5% | 6,756 s |
| The sweeps asking "is anything due?" (116 distinct functions: `claim_*`, `*_owed`, `*_due`, `reserve_*`, `settle_*`, `prepare_*` ...) | 581,997 | 47.6% | 22,463 s |
| Config and table reads a sweep repeats every round (`prompt_versions` 48,073, `platform_settings` 35,713, `profiles` 30,703, `publications`, `jurimetry_theses`, `newsletter_sends` ...) | 158,962 | 13.0% | 926 s |
| `record_market_day` (the market backfill) | 18,194 | 1.5% | 1,439 s |
| Everything else: the work actually done (AI runs, sends, webhooks, records) | 29,580 | 2.4% | 1,632 s |

**About 96% of the background traffic asked a question whose usual answer was "nothing".** Polls plus loops cost 29,219 s, 41.6% of all database execution time since the statistics began (70,268 s). Work found per poll, from the same file: `claim_case_documents` 13,797 polls for 89 documents processed; `claim_filing_packages` 13,711 for 10 packages; `claim_package_signatures` 13,712 for 7; `chat_questions_owed` 7,429 for 4 questions asked; `signature_links_owed` 7,435 for 3; `reserve_client_notices` 20,706 calls at 125 ms (2,580 s, the fifth costliest function of the database) for a `client_notices` table of 1 row.

**274,714 requests (6,544 s) polled features whose tables hold no row today**: interviews (3 x 10,391), template imports (12,569 + 12,505), agency documents (`claim_pax_document_readings` 12,069 at 73 ms, 884 s), flight alerts 18,339, trip day 8,077, welcomes 8,082, finance receipts and categorization 16,716, client money 8,690, judgment sessions 7,593, the newsletter 9,656, court login checks 118,335.

Idle day today (estimate, static count of the first calls of each sweep): about 66 requests per 5-minute beat, 25 more at each 10, 17 at each 15, 10 at each 30: **about 25 thousand a day from the clock, plus about 47 thousand from the three loops: 70 thousand requests a day, 0.8 a second, with nobody using ONE.** Signed-in users made 6,500 a day.

Separation: each poll is cheap in SQL (a 6-row table behind `claim_content_art` averaged 420 ms only because the host was in swap). **The design problem is the count and the path** (HTTPS to PostgREST, a pooled connection of the 10 the users share, a JWT role switch, a volatile PL/pgSQL call that opens a write transaction), and it grows with every feature added: each new feature adds a sweep, and several sweeps loop per firm.

## 3. Q1: the sweeps, what each asks when nothing is due

Calls per run when idle (read from the code), then the measured front function (calls, mean ms). WU = also runs while ONE is used.

| sweep (every 5 min) | idle calls | measured |
|---|---|---|
| whatsapp-outbox WU | 1 | claim_wa_outbox 18,674 / 40 ms |
| whatsapp-media WU | 1 | claim_wa_media 13,731 / 18 |
| whatsapp-scheduled WU | 1 | send_due_wa_messages 774 / 64 |
| conversation-turns WU | 1 | claim_conversation_turns 18,647 / 22 |
| signature-links, chat-data-checks, chat-questions WU | 1 each | 7,435 / 47; 7,441 / 27; 7,429 / 91 |
| chatwoot-mirror WU | 2 | chatwoot_claim_conversations 1,796 / 38; rooms 314 |
| funnel WU | 1 | funnel_due 788 / 67 |
| case-documents WU | 1 | claim_case_documents 13,797 / 32 |
| case-statements WU | 2 | claim_case_statements 13,731 / 41; account_asks_owed 10,621 / 33 |
| case-interviews WU | 3 | interviews_to_start, interviews_open, interview_resumes_owed: 10,391 each |
| piece-facts WU | 3 | prompt_versions; claim_piece_fact_checks 8,028 / 55; piece_fact_messages_owed 8,022 / 34 |
| filing-packages, filing-submissions, package-signatures WU | 1 each | 13,711 / 24; 10,030 / 34; 13,712 / 31 |
| case-drafts WU | 2 | approve_case_drafts_unattended 13,700 / 18; claim_case_drafts 13,791 / 35 |
| case-advance WU | 1 | claim_case_advances 9,666 / 33 |
| document-reuse WU | 1 | document_reuses_due 8,186 / 74 |
| filing-access WU | 1 | filing_access_owed 3,397 / **230** |
| market-reading | 3 (+1 per day read) | market_plan_captures 6,770 / 41; market_days_due 7,098; record_market_day 18,194 / 79 |
| deadline-counts WU | 1 | claim_deadline_counts 13,728 / 27 |
| session-limits WU | 1 | sessions_to_count 7,593 / 32 |
| djen-capture | 2 | prepare_djen_captures 3,879 / 54; claim_djen_captures 3,989 / 32 |
| djen-history | 1 | claim_proceeding_history_reads 3,896 / 31 |
| publication-triage WU | 2 | prompt_versions; claim_publication_triage 14,051 / 28 |
| publication-reading WU | 3 | settle_publication_readings 13,698 / 56; prompt_versions; claim 13,773 / 27 |
| publication-acks WU | 1 | publication_acks_owed 9,951 / 54 |
| template-imports WU | 2 | expire_template_imports 12,505 / 35; claim 12,569 / 17 |
| ai-health | 2 | ai_providers_down 15,907 / 18; claim_ai_health_alerts 4,998 / 8 |
| finance-categorize, finance-receipts WU | 1 each | 8,478 / 34; 8,238 / 23 |
| firm-personality, area-script WU | 1 each | 4,627 / 24 each |
| resume-readings WU | 1 | candidate_reading_due 1,076 / 52 |
| newsletter | 1 | newsletter_sends (table) 9,656 / 1.3 |
| site-disk, site-pages, site-articles, site-builds, site-diagnoses | 1 to 2 each | new on 2026-12-08: claim_site_pages 39 / 397 |
| flight-alerts, trip-day, passenger-welcome, pax-readings WU | 1 each | 18,339 / 21; 8,077 / 57; 8,082 / 24; 12,069 / 73 |

| other cadences | idle calls | measured |
|---|---|---|
| **10 min** client-notices WU | 1 + 1 per firm | notice_firms 7,315; reserve_client_notices 20,706 / **125** |
| lawsuit-outcomes WU | 5 | movements, publications x2, lawsuit_facts, close_cases_by_one: about 4,450 each |
| signatures WU | 3 | 7,306 each |
| client-money WU | 2 | 4,442; 4,248 |
| intermediate-pieces, piece-filings, referral-asks, publication-actions (2), content-pautas, pop-case-openings, site-domains, hearing-calendar, court-tracking, flight-watch | 1 to 2 each | intermediate_pieces_owed 4,140 / 87; referral_asks_owed 4,140 / 46 |
| **15 min** (13): agenda-digests, ai-stale-runs, appeal-papers, billing-cancellations, chatwoot-upkeep, lead-followups (2), meeting-reminders, weekly-digests, hearing-results, djen-cases (2), djen-watch, marketing-cost-channels, site-members | about 17 in all | prepare_djen_case_reads 1,258 / **287**; expire_stale_ai_runs 5,183 / 21 |
| **30 min** (9): files-copy (2), filing-lookup-asks, bill-reminders (1 + per firm), hearing-briefs, case-forecasts, content-readings, team-exits, whatsapp-profile, flight-checks | about 10 | refresh_case_forecasts 1,092 / 219 |
| **hourly** (7): usage-meter, filing-waits, files-upkeep (2), content-plan, radar-sources, radar-court-numbers, pax-unagreed-departures | about 8 | filing_waits_owed 108 / 340; record_usage_day 668 / 211 |
| **daily** (17): backup 03:00; billing-maintenance, maintenance, purge-leads, vault-upkeep 04:20 to 04:50; import-sweep, finance-retention, finance-documents, team-documents, payroll-documents, hiring-documents 05:10 to 05:55; finance-series 06:10; pax-retention 07:20; finance-closing 09:00; site-topics 09:20; lawsuit-amounts 10:20; billing-term-end 13:15 | 1 to 3 each; backup about 620 | team_unused_documents 1 call / 3,715 ms |

## 4. Q2: how a beat runs

- **Where**: container `relogio` (`node:22-slim`, 768 MB, 1 CPU, `clock/compose.yml`), the app's own code bundled by esbuild from the same commit (`clock/build.mjs`), `next/server` stubbed. It runs the sweeps itself; it calls no route.
- **How**: `runSweeps` (`lib/jobs/sweeps.ts:25-60`) is a `for ... await`: strictly serial, one process, one lane. Daily and hourly sweeps first, then the frequent ones rotated by the slot (`clockOrder`, `inTurn`).
- **Limit**: `BUDGET_MS = 200_000` (`main.ts:20`) bounds only the *start* of a sweep. Nothing is aborted: `createServiceClient()` (`packages/auth/src/service.ts`) sets no fetch timeout, so one hung request holds the beat. That is how beats of 200 to 500 s happened against a 200 s budget.
- **"skipped"**: a sweep due at this beat that was not started because the budget was over. It is not queued: it runs when its schedule next matches, and the rotation puts a different one first.
- **Why 18 to 74 s on a healthy day**: the floor is latency times the number of polls. About 66 sequential round trips at a plain 5-minute beat and about 118 at :00 and :30 (81 sweeps due), each 120 to 220 ms of network to Virginia (host-facts) plus 8 to 125 ms of database: 13 to 25 s before any work (estimate). Real work adds the rest inline: four DJEN day reads per beat during the market backfill, DJEN captures, AI calls ("a text takes a model a minute or two", `cases/jobs.ts:206`).
- **No memory of what ran**: `main.ts:64` computes the next slot from the wall clock; a beat that overruns silently drops the slots it covered, and `dueAt` (`schedule.ts:49-55`) matches a daily sweep on one exact minute. Four daily sweeps sit on adjacent slots (05:40 to 05:55). During the nine-hour stall of 2026-12-08 the daily sweeps from 04:20 to 10:20 whose slot fell inside an overrunning beat did not run that day (deduced from the code; the VPS log was not read). The only record of a run is the container's log (3 x 10 MB).
- **Throughput ceiling**: per-round caps (3 documents, 2 statements, 2 drafts, 2 packages, 5 turns, 10 triages, 5 readings) are platform-wide, not per firm. The retry path can write 2 drafts per 5 minutes for all firms together, and one firm's two-minute draft delays every other firm's outbox.

## 5. Q3: the loops that poll every few seconds

| loop | cadence idle | calls per idle day | measured | work it ever found |
|---|---|---|---|---|
| `conversor.ts` (`IDLE_MS = 5_000`) | 5 s | about 15,000 | claim_letterhead_paper 195,186 / 15 ms | `firm_brands` holds 1 row |
| `navegador.ts` (`worker.ts:49` `IDLE_MS = 10_000`) | 10 s, 2 calls, + beat upsert each 60 s | about 17,000 | claim_court_login_check 118,335; claim_filing_batch 118,330 | `filing_batches` 6 rows, `court_login_uses` 0 |
| `artes.ts` (`IDLE_MS = 5_000`) | 5 s | about 16,000 | claim_content_art 2,713 / 420 ms in its first 11 hours | `content_arts` 6 rows |

They exist because the app (on Vercel) has no way to wake a process on the VPS, so each process asks. Around them: five containers always up with memory limits of 5.15 GB in all plus 2 GB of shared memory (`compose.yml`): Gotenberg with LibreOffice (1 GB) for a conversion that happens once per firm, two Playwright images, four bundles of the same code graph.

**Accounting of the 1.22 M**: loops 434.6 k; sweep polls 582 k; repeated config reads 159 k (of which about 22 k are the browser's beat mark, estimate); market writes 18 k; real work about 30 k.

## 6. Q4: the same work from three places

Every kind of work can start from `soon()` (web host, after the response), from its sweep (VPS) and, when the clock looks silent, from `sweepWhileUsed()` (web host again). The claims make this safe: no evidence of double work was found, and that part is well built. What it costs and risks:

1. **The web host is the worker.** `after()` on a Vercel function runs AI work of minutes; `queueConversationTurn` sleeps 5.5 s inside the function before the model is even called (`agent-work.ts:2832-2845`). A function killed at its limit leaves a claim that must go stale before the sweep retakes it, and nothing records that it was lost (`console.error` only).
2. **Inside the clock `soon()` does nothing** (`build.mjs:24-29`: `after` throws, `soon` returns false). The `djen-capture` sweep says "what arrived is triaged right after, not at the next beat" (`publications/jobs.ts:68`) but calls `queuePublicationTriage()`, a no-op there. Chains started by the clock (capture, triage, reading, action, deadline count) advance one hop per position in the rotation or per beat: up to 20 minutes for a four-hop chain (estimate).
3. **The fallback amplifies a stall.** The beat writes `clock_beat` at its *end* with the slot's time (`main.ts:32-36`). When beats take more than 5 minutes every other slot is dropped, so for part of each cycle the mark is older than 15 minutes while the clock is alive; every warm Vercel instance then starts 55 sweeps for up to 150 s (`while-used.ts:8-11`) against the same stalled database, through the pool the users need. Deduced from the code, not observed in a log.
4. **Singletons by convention.** DJEN, backup and newsletter must never run twice; what prevents it is the absence of `whileUsed` and a README line ("never beside a running clock"), not a lock in the database.
5. **Three entry points and a bespoke queue per work**: 52 claim functions, each with its own attempts and stale rule in its own `platform_settings` key, each needing its pgTAP and roundtrip test.

## 7. Q5: backups

- **What and how** (`packages/backup/src/index.ts`): inside the clock's 03:00 beat, one direct Postgres connection reads `select *` of every public table but three (`tables.ts`), by cursor, gzips JSONL and uploads **one object per table** (two for `market_decisions`). About 310 queries and 310 uploads; 132 tables are empty and still get an archive each night. The 254 s are round trips, not data (106,836 rows, 33.9 MB of heap).
- **Where**: bucket `backups` of **the same Supabase project it backs up**. 30 runs kept (`backup_runs` 30 rows), 7,045 objects, 104.6 MB.
- **What it is worth**: no DDL, no roles, no storage objects, each table read in its own transaction (no snapshot across tables), and **no restore code anywhere in the repository** (grep `restore`: comments only). The README says so honestly. It would not survive the loss of the project and has never been proven to load back.
- **What it costs**: a full read of the database every night on a host in swap (the 2026-12-08 stall began after it), and because it is a "rare" sweep it goes first and uses the whole 200 s budget: every other sweep of the 03:00 beat is skipped.
- **`firm-files-copy`, `file_copies`, `file_copy_removals`** (migration 0205, `lib/files/copy-work.ts`): a second bucket in the same project holding a copy of each file (57 objects, 16.7 MB, exactly doubling `firm-files`), with a trigger that queues the copy's removal when a file's record goes, so an erasure reaches the copy (well done). `docs/HISTORICO.md:165` records the limit: it protects against one object deleted by mistake, not against losing the project. Two polls every 30 minutes.

## 8. Q6: what is left of Inngest

`packages/jobs` (22 lines: a client and a re-export), `app/api/inngest/route.ts` serving `functions: []`, a deploy step that PUTs the route up to 5 times with 60 s timeouts (`deploy.yml:128-143`), `INNGEST_SIGNING_KEY` on Vercel, `inngest` 3.54.2 with `@inngest/ai` in the lockfile and in a serverless function's bundle, `transpilePackages` in `next.config.mjs:41`, a needless dependency in `packages/backup/package.json:16`, a stale description in `packages/jobs/package.json` ("holds one function there (one-tick)"), and **30 test files that mock `@flyee/jobs` with a `sendEvent` that no longer exists**. Runtime cost: none. It stays only so a sync can tell Inngest there is nothing to call; deleting the app in Inngest's dashboard once makes all of it removable.

## 9. Other findings

- **N+1 per firm inside sweeps**: `reserveNotices` calls `reserve_client_notices` once per firm (`notices/work.ts:33-44`), each running `notice_candidates` (20.9 kB of PL/pgSQL) whether or not anything is due or the hour allows sending. At 500 firms: 500 serial calls of 125 ms every 10 minutes. `bill-reminders` and `usage-meter` have the same shape.
- **Market capture**: `market-reading` runs every 5 minutes for the platform. It produced `market_decisions`: 86,607 rows, 61.7 MB with its 8 indexes (indexes 33.7 MB, heap 28 MB), **42% of the database**, for 30 cases; public data that can be read again from the DJEN, and copied whole by the backup every night.
- **Readiness reads repeated**: four sweeps read `prompt_versions` every round (48,073 reads) to learn which provider is configured, a fact that changes only when the operator publishes a version. `aiProvidersDown` already shows the fix (a 30 s cache in the process).

## 10. What is well built and stays

- **Claim before work, in the database**, with `for update skip locked` and a ticket; `pg_advisory_xact_lock` per firm in `reserve_client_notices`; outbox rows written in the statement that reserves them. No double send was found.
- `schedule.ts` is pure and tested; `runSweeps` isolates each sweep; logs hold counts and keys only; `slowestSweeps` names where a beat's time went.
- The AI account gate (`aiPausedFor`): no firm's try is spent on a refused key.
- The deploy of the workers: one restricted SSH key that can run one command (`receber.sh`), the new version tried with the server's keys before it replaces the running one, graceful stop between beats and between lawsuits, three versions kept.
- Sweeps declared beside their code with a test that none is forgotten (`registry.test.ts`).
- `NEVER_BACKED_UP` with its test; the erasure that reaches the file copy; the art renderer isolated from the filing browser.

## 11. As if starting over

**One durable queue, one worker, no polling over HTTP.**

- `jobs(id, kind, org_id, key, payload, run_at, state, attempts, locked_until, last_error)`, unique `(kind, key)`, partial index on `run_at where state = 'queued'`. `enqueue_job()` is called **inside the domain function that creates the work** (transactional outbox) and does `pg_notify('jobs', kind)`.
- **One worker on the VPS** with a direct Postgres connection (session mode, so `LISTEN` works), never PostgREST: it sleeps until NOTIFY or the next `run_at`, claims with `for update skip locked`, and has lanes with their own concurrency (messages 4, AI 2 to 4 with a per-firm cap, court browser 1, render 1). Gotenberg and Chromium become sidecars the worker calls or starts on demand; the three poll loops disappear.
- **The web host enqueues and answers.** `soon()` and `sweepWhileUsed()` go; the 5.5 s debounce is `run_at = now() + 5.5 s` on a key per conversation.
- **Claim-then-send and idempotency are kept**, in one implementation instead of 52: the unique key makes a second enqueue a no-op, `locked_until` is the stale rule, attempts and backoff are columns, a dead job is a row the operator sees in `/admin`. Vendor sends keep their outbox row; handlers keep the audit event.
- **What is truly periodic** (my classification of the 105, estimate): about 20 are cron (backup, the retention and purge sweeps, usage meter, files upkeep, radar, DJEN probe, finance closing and series, billing term end, forecasts, market increment); about 25 are due at a moment known when the fact is written (notices, reminders, follow-ups, digests, scheduled messages, trip day): a job with `run_at` written then and rewritten when the fact changes; about 60 are events. Cron entries are rows with `next_run`, so an overrun delays a run and never drops it.
- **Expected idle day**: a safety poll each 60 s (1,440 indexed queries on one persistent connection), about 200 cron runs, about 1,000 time scans: **about 3 thousand statements a day against about 70 thousand HTTPS requests today**, none of them through the 10 connections users share.
- **Backups**: `pg_dump` in custom format from the VPS (vault and test-chat data excluded with `--exclude-table-data`, market data dumped weekly or not at all), **one object per night outside the Supabase project**, with a monthly restore into the embedded Postgres the tests already use; files synced off-site instead of copied to a sibling bucket.
- **Market data** as a nightly increment into aggregates by court, unit, judge, airline, problem, result and month, read only for firms with the module.

**Steps that need no rewrite** (in order of return): (a) idle back-off of the three loops from 5 to 10 s to 60 s, or one `worker_wants()` call for the three: about 45 thousand requests a day gone; (b) one `sweeps_with_work()` function the beat calls first, so a sweep with nothing due makes no call: about 25 thousand to about 300 a day; (c) the backup moved off the beat, to `pg_dump`, off-site; (d) `clock_beat` written at the start of a beat, a fetch timeout on the worker's client, and a `last_run` per daily sweep; (e) Inngest deleted.

## Appendix: method

- Sweeps counted with grep of `when: { ... }` in `apps/web/src/lib` and `src/modules`, tests apart; idle calls read from each sweep's `run` and the first calls of the function it delegates to (all every-5 and every-10 sweeps read; the others sampled by their front function).
- Poll pattern used for the split: `^(claim_|reserve_|expire_|settle_|prepare_)`, `(_owed|_due)$`, and 22 named front functions (`notice_firms`, `interviews_open`, `market_days_due`, `ai_providers_down`, `close_cases_by_one` ...). Some of those calls did find work, so "96% found nothing" is an upper bound by a few points; the work counts in section 2 bound it from the other side.
- Empty tables are empty today; rows deleted earlier would not show.
- Not verified: the VPS's log, its location, the Vercel function limit that applies to `after()`, whether PostgREST spreads the clock's calls over all pool connections.

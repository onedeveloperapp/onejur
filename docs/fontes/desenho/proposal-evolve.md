# ONE · design proposal: evolve in place

Stance: keep Supabase (PostgREST, RLS, RPC functions), Next.js on Vercel, the worker on the VPS and MUI. No change of transport, no change of UI library, no rebuild. Numbers are labelled **measured** (audit finding id or facts file), **estimated** (method given) or **assumed** (to confirm). Finding ids are the audit's.

## 1. Thesis

1. The bill is not what is inflated (today it is near zero: free Supabase, Vercel Hobby, a shared VPS); the work per request is, and a 426 MB host in another continent cannot carry it. Paying about US$60 a month (assumed) for the right size in the right place is the first fix, and it is the owner's.
2. Three software changes remove most of the measured load without rewriting a read function: a **mark** (a counter per case and per firm, bumped by triggers) so a pulse is a key read and nothing is recomputed while nothing changed; the **header and the session** taken off the per-request and per-minute path; **one question per beat** for background work.
3. Everything ships alone, behind a setting that switches it back, on the tests that exist. Six phases, about 36 working days; the first two weeks are exact below.
4. What stays inflated at the end: 2,057 functions in one exposed schema, 52 embedded queues, the rule of who holds a case written twice, a case view of about 50 requests, a client-rendered MUI front end whose floor is about 260 to 300 kB per page.
5. Evolving stops paying when a firm of thousands of cases makes the wide read functions the cost (a stored case state is then needed, phase 5 starts it), and when the client's link must load on a phone in under 200 kB (that needs its own root without MUI: a contained rebuild, the owner's call).

## 2. Topology

**Today (measured, host-facts.md, measured-extra.md).** Web: Vercel Hobby, functions in São Paulo. Database: one Supabase project in us-east-1 on Nano (426 MB, in swap), shared by production and development, 120 to 220 ms per round trip. Worker: a shared VPS in Campinas (4 vCPU, 16 GB, ONE using about 2.5 GB of 11.3 GB of limits): clock, ONE's browser, converter, Gotenberg, art drawer, Chatwoot stack, OpenWA. Bill: Supabase 0 (assumed: Nano is the free size), Vercel 0, VPS share not known.

**After, for 5 firms.**

| Part | Where | Size | Monthly (assumed list prices, to confirm) |
|---|---|---|---|
| Production database, auth, storage | Supabase, São Paulo, own project | Small (2 GB) | Pro US$25 + Small US$15 |
| Development and previews | Supabase, second project | Micro (1 GB), paused when idle if the plan allows | US$10, covered by the plan's US$10 compute credit |
| Web | Vercel, `gru1` | Pro, one seat | US$20 |
| Worker | the same VPS, same five containers | unchanged (not short of memory: measured-extra.md) | unchanged, not known |
| Backups outside the vendor | object storage chosen by the owner | under 1 GB | a few US$ (assumed) |
| CI | GitHub Actions | as today | minutes per month not verified |

Total: about **US$60 to 65 plus the VPS** (assumed). It goes up from about zero; what it buys is a host out of swap, 2 to 5 ms per round trip instead of 120 to 220 (estimated: same-region), production apart from development, and a plan whose terms allow commercial use (Hobby does not, infra-topology-8).

Order: the compute size is raised **in place on day 1** (a setting and a restart of minutes), before any code. The move to São Paulo is a dump and restore of 147 MB with the `auth` schema and two buckets, one announced night window of about an hour (estimated, infra-topology report), in phase 3. Nothing in phases 1 and 2 waits for it.

**At 50 firms (thousands of cases each).** Same parts. Database Small or Medium (US$15 or US$60, assumed) decided by the phase 5 measurement with a synthetic firm of 5,000 cases; PostgREST's pool raised from 10 to about 20 where the platform's setting allows (not verified). Vercel Pro unchanged (pulses and the header no longer invoke functions). VPS: Chatwoot gone by the owner's schedule (frees about 725 MB, measured); OpenWA is the wall if firms choose WhatsApp Web (300 to 500 MB per number by the kit's rule, infra-topology-12): priced into the tier that allows it, the owner's decision. The clock runs three lanes instead of one (phase 4). Estimated bill: US$65 to 110 plus the VPS.

**At 200 firms.** This design reaches its limits: about 1,000 people means 50 or more mark reads per second (cheap, but through the API pool), a beat that asks for all firms in one question but still runs work in one process, and one Chromium for court filing. What changes then: Supabase Realtime carries the marks instead of polls (the owner's open question in db-hot-paths), the worker takes a direct connection and one jobs table (structural), a second worker machine for browsers, database Large (US$110, assumed). Estimated bill: US$200 to 300. That step is outside this proposal.

## 3. Database

**Schemas.** One, `public`, as today. No split: moving 2,057 functions between schemas touches 1,036 RPC names and every grant for a cost that is inference, not measurement (PostgREST's 77.8 s cache load was on the swapping host; db-schema-5). Re-measure the cache load on Small before spending anything here.

**The read side: stored versus computed.** Everything stays computed on read by today's functions, with three additions that stop them from running when nothing changed:

1. `case_marks(case_id, org_id, rev bigint, changed_at)` and `firm_marks(org_id, rev bigint, changed_at)`. One generic trigger function `bump_marks()` on the 58 relations `case_pulse` hashes today (0352) and on the firm tables `firm_pulse` reads (0388). Row-level, `after insert or delete or update of <shown columns>`, bumping once per case and per firm per transaction (a transaction-local setting is the guard, so a bulk update is one bump). Column lists leave out what no screen shows: the workers' claim columns of `case_drafts`, `case_documents`, `flight_checks`, `proceeding_tracking` (live-and-polling-7) and `client_links.last_opened_at` (ux-data-flow-8). The pattern exists in small: `case_row_wakes_advance` on 10 tables (0039) and `filing_pulse` naming its columns.
2. `case_pulse` and `firm_pulse` keep their names, arguments and answer shape, so no client changes: the stamp becomes `rev` plus the hour (what changes with time alone, an overdue count, is re-read at most once an hour per open screen). The old bodies stay as `case_pulse_hash` and `firm_pulse_hash` for one job: a roundtrip test and a nightly sample assert that whenever the hash moved the mark moved. `platform_settings` key `pulse.mode` (`hash` or `mark`) is the rollback.
3. Phase 5 only, after measuring: `case_state` (one row per case: holder, why, step, since, the list's flags, `rev` it was computed at, day it was computed) filled by the existing SQL `case_standing` for cases whose mark moved, and `firm_read_cache(org_id, key, rev, hour, body)` for the firm-wide answers of the header (the ten attention functions). The rule stays the tested SQL twin; only its answer is kept.

**Composed reads.** New SQL functions that only call today's tested functions and return one JSON object, as `firm_pulse` already proves works: `my_viewer()`, `firm_attention(org)` (the ten attention functions and the approvals counts, for the header and the home), `home_top(org)`, `home_side(org, period)`, `case_core(case_id)` (the 29 plain table reads of load-case.ts as one answer), `client_link_view(token)`. Each key holds exactly what the old RPC returned, so the TypeScript mappers are reused unchanged.

**Jobs.** The 52 embedded queues and their 52 claim functions stay (the claims are sound: background-work summary). Added: `sweeps_with_work()` returning the keys of the sweeps that have something due, each an `exists` over the partial index its claim already uses; `worker_wants()` for the three VPS services; `sweep_runs(sweep, last_run, last_ms, last_error)` as the schedule's memory.

**Functions, triggers, policies.** No function is rewritten except the two pulses (bodies replaced), `is_superadmin()` (the second factor added, section 14) and the few named in section 14. The 231 support-visit triggers stay: their cost is unmeasured and small, about 22 functions rely on them alone (security-and-invariants-6), and pgTAP 0012 guards them. Policies stay as written; the initplan form (`org_id = (select current_org_id())`) is a phase 5 item only if a direct table read is measured returning hundreds of rows (RLS is 2.5% of database time, db-schema-6).

**Settings.** `statement_timeout` 8 s for signed-in and 3 s for anon stay; `client_link_view` gets its own 6 s through a function setting PostgREST hoists (to verify on the project's PostgREST version). `idle_in_transaction_session_timeout` 0 becomes 60 s. `pg_stat_statements.track_planning` and `track_functions = 'pl'` on for one week in phase 0 where the platform allows (not verified).

**Analytical data.** `market_decisions` (58.9 MB, measured) stays in the database: on a paid plan it is small. It leaves the nightly backup (public, re-collectable: an owner's decision, background-work-10). The case card's forecast reads the daily cache the firm's forecast already uses instead of aggregating per request (db-schema-2).

**Expected object counts (estimated by adding the items above to the measured counts).**

| Object | Today (measured) | After | Why |
|---|---|---|---|
| Tables | 313 | about 317 | +`case_marks`, `firm_marks`, `sweep_runs`, `case_state`, `firm_read_cache`; −`notice_optins` |
| Functions | 2,057 | about 2,050 | +about 18 (composed reads, marks, queue questions); −about 25 with no caller |
| Triggers | 472 | about 535 | +about 60 mark triggers. This design adds triggers; it does not remove the 231 |
| Indexes | 995 | about 992 | −2 exact duplicates, −6 prefixes of a unique one; +5 primary keys, +1 on `ai_runs` content key |
| Functions a signed-in person can execute | 732 | about 700 | −about 36 helper grants (db-functions-5), −2 (section 14), +6 composed reads |
| Policies | 323 | about 327 | +select policies of the new tables |

## 4. Request path

**How the server and the browser reach the database.** Unchanged: supabase-js to PostgREST, the session client under RLS for page reads, the service role in actions, jobs and webhooks. The browser keeps asking its pulses straight to Supabase, and now also the header's list.

**The session check.** The middleware and `getMemberContext` call `auth.getClaims()` instead of `getUser()`: the token is verified locally against the published ES256 key (measured-extra.md: the key is published; whether today's tokens are signed with it is not verified: read one token's header first; if they are still HS256 the project's signing key is rotated in the dashboard, a setting, and until then `getClaims` falls back to the network call, so the change is safe either way). A refresh on expiry gets a 2 s deadline; when the auth server does not answer the person keeps the page and is not sent to sign-in (request-fanout-5). `getUser()` stays where revocation must be immediate: the operator console, the second-factor screens, impersonation. The matcher skips prefetch requests, `robots.txt`, `sitemap.xml` and the public site (request-fanout-12).

**The viewer.** `my_viewer()` replaces memberships, profiles, product_modules, `firm_finance_access`, `second_factor_required` and the support-visit lookup: one round trip, memoized per request as today. `org_entitlements` leaves the awaited path: one server file reads it (request-fanout-7); it becomes a lazy read cached 60 s per firm with a tag the billing webhook and the operator's grant clear. The layout hands the viewer to the shell, so the chips stop asking the auth server four times and the database four times from the browser (request-fanout-9).

**Round-trip budget (database plus auth requests), held by a call-count test per loader against a counting fake client.**

| Request | Today | Budget after phase 2 | After phase 5 |
|---|---|---|---|
| Session check | 2 auth calls (measured, request-fanout-5) | 0 | 0 |
| Fixed path before a page reads | 7 in 5 to 6 hops (measured) | 1 | 1 |
| Home, full load | 36 to 40 server-side, about 67 with header and chrome (measured by count) | 15 or fewer | 12 or fewer |
| Case, full load | about 107 to 127 in 13 to 15 hops (measured by count) | 60 or fewer in 5 hops | 25 or fewer |
| Other screens | 3 to 37 | page reads plus 1 | same |
| Soft navigation | fixed path plus page plus 18 to 20 of the header | page reads plus 1; header 0 | same |
| Server action | 1 auth + 5 context + write + the route read again | 1 + write + the route read again | same |
| Client's link `/c/[token]` | 16 to 19 in 3 to 5 hops (measured by count) | 2 (view, logo URL cached per firm) | 2 |
| Header | 20 to 24 per navigation and per minute (measured) | 0 per navigation; 1 mark read per minute from the browser; 1 composed read when the mark moved or the drawer opens | the composed read answered from the cache |

**Inside a page.** Duplicates go first because they are free: `firm_team` 5 times, `firm_hearings` 4, `firm_deadlines` 2, `platform_settings` 4, courts and court systems twice (request-fanout-3) become one each through request-scoped `cache()` wrappers and one merged call. On the home, the page reads `home_top` once and hands its answer to the header (today the four heaviest reads run three times per view, db-hot-paths-3). The setup shown on `/inicio` is decided from the viewer before the home's reads run (ux-data-flow-11).

**Caching.** Reference tables the operator edits (product_modules, non-secret platform_settings, courts, court_systems, psc_providers, airlines, piece_kinds, deadline_acts, law_areas) in `unstable_cache` for 10 minutes with a tag the operator's write clears (request-fanout-10); the airlines table is no longer read by the general `/casos` list unless the module is chosen (the owner's rule of 2026-12-05). A firm's own data is never cached in the app process; from phase 5 it is cached in the database keyed by the mark. `staleTimes.dynamic` stays 0 until phase 6, where 30 s is tried behind a walk of the live screens.

## 5. Liveness

**How a screen learns.** Polling stays (no socket): `useLiveRead` is kept as built (hidden tabs silent, one ask in flight, failure said). What it asks becomes a primary-key read of one mark row under RLS: 2 to 20 ms on today's host by the plain reads measured there (db-hot-paths numbers) against 372 and 392 ms. Cadence unchanged (20 s idle, 1.5 to 2 s while ONE works), except the attendance, which is `busy` only while a conversation is open and recent (live-and-polling-9). The bell and the header follow the same firm mark from the browser: no timer goes through Vercel, and none calls the auth server (live-and-polling-14).

**What a change re-reads.** Still the whole route (`router.refresh()`): per-card reads are not in this design. What changes is how often and how much: the mark no longer moves for worker bookkeeping, for a parked case's `checked_at`, or for a client's page poll (live-and-polling-7, ux-data-flow-8); the route reads fewer things once; the case screen uses the `advance` answer the pulse already returns for its two "ONE is looking" lines (live-and-polling-13). The client's page polls `client_link_stamp(token)` (its case's mark) and re-reads only when it moved; its visit is recorded at most once in ten minutes, outside the mark.

**What changes with time alone.** The stamp carries the hour, so an open home is re-read at least hourly; the case's `advance.due` comes with each pulse.

**When a read fails.** The case's behaviour becomes the rule for the seven live screens: a refresh that fails keeps the last good drawing and says since when (ux-data-flow-6); the attendance keeps the typed reply per conversation in session storage. The home no longer blanks when `firm_today` fails and no longer under-counts in silence: `home_top` either answers whole or the list says it could not be read, with a retry in place (ux-data-flow-7). On the client's link a failed read can no longer look like "nothing owed": `client_link_view` answers whole or the page says it is unavailable and offers to try again (ux-data-flow-5); `/c` gets a `loading.tsx` and an `error.tsx`.

## 6. Background work

**Queues.** As today: state columns on the domain tables, claim-then-send with `for update skip locked`, what is due recomputed from the data at each beat (rule 6 holds). No jobs table.

**The beat.** Every five minutes the clock calls `sweeps_with_work()` once and runs only the sweeps it names; a sweep whose question cannot be written as one `exists` is marked `always` and runs as today. Once an hour the beat runs every sweep regardless, so a wrong predicate delays work by at most an hour instead of losing it; `registry.test.ts` fails when a sweep declares neither. A module's sweeps are asked only for firms that have the module (residue-3, the owner's rule). The notices sweep becomes one set question over all firms instead of a call per firm (db-hot-paths-13).

**The schedule's memory.** `sweep_runs.last_run` per sweep: a daily or hourly sweep runs when its last run is before its latest slot, so a long beat delays it and never drops it (background-work-7). `clock_beat` is written when a beat starts and refreshed while it runs (background-work-5). Every call of the worker's client gets a fetch timeout. The backup leaves the beat (section 9).

**Lanes.** The clock process runs three loops instead of one serial lane: messages (WhatsApp outbox, conversation turns), AI work (documents, publications, drafts), everything else. The claims are skip-locked already, so this is concurrency in one process, not a new queue; the per-round caps (2 drafts, 3 documents, 5 turns, platform-wide today, background-work-4) become settings per lane.

**The three VPS services.** Phase 1: idle wait from 5 and 10 s to 30 s, back to 5 s for ten minutes after a job. Phase 4: each holds one `LISTEN` connection (postgres.js through the session pooler, as the backup already connects), the functions that enqueue a letterhead, an art, a batch or a login check call `pg_notify`, and the poll becomes a five-minute safety. The five containers stay always on: their real memory is about 712 MB (measured), not worth engineering time.

**The web host as worker.** `soon()` stays for work a person waits on. `sweepWhileUsed` stays as the fallback but treats a mark it could not read as "database slow, do nothing" instead of "clock silent", and leaves the header's read (background-work-5, live-and-polling-8). From phase 4 a draft started by a person is enqueued and woken on the VPS instead of running up to 240 s inside a Vercel function (ai-layer-6).

**Retries.** Unchanged: each queue's attempts column and stale-claim rule.

**What an idle day costs.** Today about 70,000 requests (estimated, background-work) and about 609 s of database time (derived: 29,219 s measured over 48 days). After phase 1: about 37,000 (estimated: loops 11,520, clock unchanged). After phase 4: about 4,000 requests (estimated: 288 beats of about 8 calls, 24 full rounds of about 60, about 1,150 safety polls) and about 60 s (estimated).

## 7. Front end

**Rendering model.** Unchanged: server loaders feeding client views, MUI with Emotion, Tailwind over tokens. No screen is converted to server components. The palette, logo and type are not touched.

**What changes, in order of payoff per day.**

1. `/inicio` stops importing the setup wizards statically (`inicio/page.tsx:2,4`): `next/dynamic`, loaded only while a setup is owed. Measured basis: `/inicio` is 772 kB while `/tarefas` and `/numeros`, same shell, are 281 and 270 kB (route-table.txt); `/configurar` is 493 kB.
2. The menu's icon registry maps its about 42 names instead of importing 431 icons (frontend-weight-3); the 686 unused icon files leave the repository and the type program (residue-6).
3. The add menu's panels and the 54 statically imported dialogs and drawers load on first open (frontend-weight-7, -8). The case's six tab panels stay mounted hidden: that is a recorded decision of the owner's canvas.
4. Strings: the root layout stops serialising the whole catalog into every HTML document (996 kB minified, about 250 kB gzip, measured file size). The public site and sign-in receive only `marketing` and `auth` (frontend-weight-2). The token pages receive a subset generated at build time from the keys their files use (how `prune-messages.mjs` treats dynamic keys: not verified). The logged area imports the product catalog from a client module, so it is a hashed chunk the browser caches between visits instead of bytes inside each document. The catalog stays one flat namespace.
5. The white overlay and the mount gate leave (frontend-weight-1, ux-data-flow-10) after a before and after capture shown to the owner: on a hard load the person sees the shell and the skeleton instead of a white page.
6. The home's three slow cards (`firm_one_timeline` 3,942 ms, `firm_home_numbers` 2,483 ms, `firm_content_week` 1,887 ms by recorded means) become async server components in their own `<Suspense>` slots passed into the client view, so the list of what waits paints first (ux-data-flow-1).
7. About 1,190 lines of override CSS for components never rendered, six dependencies with no import and their styles leave (frontend-weight-9, -10).

**Budgets.** A script reads the build's route table in CI and compares it with a budget file that starts at today's measured values and only goes down: home 450 kB, case 650 kB, client's link 380 kB, sign-in 300 kB, any new dashboard route 350 kB (targets estimated from the lighter sibling routes of the same shell; one `@next/bundle-analyzer` run in CI replaces them with attributions before the work starts).

**While a page loads and when a part fails.** Hard load: shell and skeleton at once, the list first, slow cards streaming. A failed card says so in its place with a retry; a failed live refresh keeps the last good drawing (section 5).

**What does not change.** 96% of the logged area's component lines stay client code; every page still carries MUI and Emotion; the public site stays dynamic (the root layout calls `headers()`), at 121 to 257 kB (measured).

## 8. AI layer

**Queues and lanes.** The per-task queues stay; their idle polls (142,391 claims for 1,077 runs, ai-layer-1) disappear with `sweeps_with_work()`. AI work gets its own lane in the clock with a concurrency setting, so one firm's draft no longer delays another's message; work a person starts moves from the Vercel function to that lane (section 6).

**Idempotency.** `ai_runs.input_hash` gets its reader: an index on (org_id, task, prompt version, input_hash) for succeeded runs, and `start_ai_run` answers with the stored run when the same content was already read inside the firm, for tasks flagged `reuse_by_content` in `ai_tasks` (readings and classifiers on; conversation turns off). A reclaimed work no longer pays twice (ai-layer-2). Reuse across firms is not done: isolation.

**Caching.** The Anthropic provider marks the system prompt and schema as a cacheable prefix; cache tokens are recorded and priced from data (rule 4), so the ledger does not under-report (ai-layer-3). Reordering the draft's content and making the court robot's exchange append-only come after, each as a new published prompt version (the owner's rule that a version reaches cases only by publication). The saving is not claimed in numbers: per-task token totals were not in the audit.

**Budgets.** A monthly allowance per tier as data, checked in `start_ai_run`: warning at 80%; at the limit background work waits and what a person asked for is handed to the person, said as such (ai-layer-9). The amounts are the owner's.

**Retention.** A sweep clears `ai_runs.output` 30 days after the run when no approval waits and the domain row holds the answer; `erase_person` reaches the runs of a person's conversation, interview and drafts (ai-layer-10). Which functions still read the answer from the run is checked first (not verified).

**Small fixes.** Effort set on the seven Sonnet versions that run at the default (ai-layer-11), as new versions the operator publishes. The operator console refuses to publish a version whose provider has no key in production; whether `GEMINI_API_KEY` is set is the owner's to confirm (ai-layer-13).

**Not in this design.** Streaming a model's text to the person (ai-layer-5), one call per document or publication (ai-layer-4), a batch lane (ai-layer-8), two round trips per run (ai-layer-7). The run's bookkeeping stays four to six calls, each a few milliseconds once the database is in São Paulo.

## 9. Engineering

**Code organization.** No move of files. Three conventions, each held by a check: a loader's database calls are counted against a budget (`*.calls.test.ts` with a counting fake client: home, case, client's link, header, attendance, finance); a helper that reads a fact a sibling may read is wrapped in `cache()`; a new screen reads one to three functions, as `/tarefas`, `/pessoas` and `/numeros` already do (request-fanout-14).

**Types.** `check:db-refs` stays the guard of names (1 s in CI, measured). No generated `Database` type: 2,057 functions in one type would weigh on a type check that already takes 13 min 41 s (measured), and most answers are jsonb anyway (code-organization-1). The Drizzle mirror leaves.

**Where a rule lives.** As today: `packages/rules`. The six rules written on both sides stay twins held by their tests (db-functions-6). One convention for new work: a new deciding rule is TypeScript run by the worker and stored with its version, as qualification does (0147), never a new SQL twin.

**Migrations.** The numbered chain stays; no squash now. Four changes: (1) a `checksum` column in the ledger, filled from the files as they are, and the runner refuses an applied file whose checksum changed; (2) `set lock_timeout = '5s'` at the top of every run; (3) the eight hub functions and the pulses (80 of the 655 rewrites, db-functions-1) move to `packages/db/functions/<name>.sql`, applied by the runner when their hash changes, and `harness:check` refuses a numbered migration that redefines one of them, so a change to `discard_file` is a diff and the lost-branch class (0380) ends for the functions where it happens; (4) from phase 3 the deploy applies pending migrations to production, after the checks, before promoting the app.

**Tests.** pgTAP and the round trips stay as written. `--test` against the project production uses is refused by the gate script (section 14). New pgTAP files may use `two_firms()` and `sign_in()` from a fixture file the embedded runner loads (the 366 existing files are not rewritten). The embedded runner takes `--data` and `--port` and removes its cluster at the end (52 clusters and about 9.7 GB are on disk, migrations-and-tests-11).

**CI (measured today: verify 22 min 35 s, database 15 min 15 s).** verify splits in two jobs that run side by side: type check alone (icons and mirror gone, `--incremental` with the build info cached between runs) and lint, tests, build (their measured steps sum to 8 min 45 s with install). ESLint drops `parserOptions.project`: no enabled rule uses types (migrations-and-tests-3). Vitest runs node by default and jsdom for `*.test.tsx` (migrations-and-tests-10). database: migrate once (`--then`), keep the migrated database as a cached template keyed by the migrations' hash, and run pgTAP in two workers on two copies (the runner has two cores: assumed). Target wall time 12 minutes (estimated); the type check is the long pole and stays near 8 to 10 minutes cold (estimated).

**Deploy.** One workflow order instead of two that start together: a `gate` (lint, type check, unit tests, the database job) must pass before production is promoted and before the clock is shipped (infra-topology-10); the Vercel CLI version is pinned; the region is written in versioned config. A docs-only push still skips. Time to live goes from 7 to 10 minutes unchecked to about 20 checked (estimated); an emergency path is a manual run that names the commit and records who ran it.

**Environments.** Local: embedded PostgreSQL for the suites, as today. Development: its own Supabase project (previews and walks point at it). Production: its own project, written to only by the deploy and the app. The clock's four services each get only the keys their work needs instead of one shared file (infra-topology-5 and its open question).

**Backups and restore.** The platform's daily backup (assumed part of the paid plan: to confirm) is the first restore path. A nightly `pg_dump` in custom format runs on the VPS as its own timer, never inside a beat: schemas `public` and `auth`, without `market_decisions` data and without the vault's sealed secrets being copied anywhere new (the vault stays excluded as `packages/backup/src/tables.ts` rules today), one object a night to storage outside the vendor, kept 30 days; the `firm-files` bucket is synced there too, and an erasure reaches the copy as 0205 already does inside the project. Once a month the dump is restored into the embedded PostgreSQL and the two-firm isolation test runs on it; the result is a row the operator sees. The per-table export (about 620 requests a night, 132 empty archives, background-work-6) and `firm-files-copy` leave after the first verified restore, with the owner's yes.

## 10. What leaves

**Safe now (engineering only).**

- The Drizzle mirror: `packages/db/src/schema`, drizzle-orm, drizzle-kit, both configs, `db:schema:pull`, the "ORM: Drizzle" lines (db-schema-13, code-organization-6, residue-9, migrations-and-tests-12).
- 686 unused icon files and the all-icons registry (residue-6, frontend-weight-3, frontend-weight-13).
- Six dependencies with no import and their styles, after moving the `IDataset` type (frontend-weight-10, residue-11); about 1,190 lines of override CSS for components never rendered (frontend-weight-9).
- 19 unreachable non-marketing source files and `offer-preview.tsx` (residue-12, code-organization-14).
- The kit's bot and its Next and React templates under `packages/atendimento`; the deploy files move to `infra/`, they are not deleted (code-organization-13, infra-topology-6).
- `notice_optins` (db-schema-10, residue-4); about 21 functions with no caller, with their pgTAP lines, keeping the four operator write paths, `rls_auto_enable`, `seed_test_trips` and `deadline_needs_review` (db-functions-14, residue-4); `record_ai_spend` (ai-layer-14).
- 2 exact duplicate indexes and the 6 plain indexes that are a prefix of a unique one (db-schema-11).
- The second, third and fourth computation of the same read on the home and the case (db-hot-paths-3, db-hot-paths-10, request-fanout-3, live-and-polling-10); the header's read on every navigation (request-fanout-1); the shell's repeated browser reads (request-fanout-9); the awaited `org_entitlements` (request-fanout-7, db-hot-paths-11).
- `eslint` `parserOptions.project` (migrations-and-tests-3); the second migration from zero in CI (migrations-and-tests-9); 52 private database clusters on disk (migrations-and-tests-11).
- The pgTAP run against the database production uses (migrations-and-tests-6).
- Documents and config of the previous product: seven docs, the flyee.club half of `docs/DEPLOY.md`, `packages/billing/README.md`, `.vercelignore`'s absent folder, the Stripe and Inngest keys of `.env.example`, two tracked files of `.next-verify`, the "MUI X Premium" comment (residue-13, infra-topology-13, frontend-weight-14).
- The white overlay and the mount gate, after the owner sees the capture (frontend-weight-1, ux-data-flow-10).

**A decision of the owner.**

- Supabase Pro with Small now; the São Paulo project and its night window; Vercel Pro; where backups live outside the vendor.
- Deleting the app at Inngest, after which the package, the route, the deploy step, the dependency and 30 test mocks leave (background-work-11, residue-10, infra-topology-7).
- The per-table backup and `firm-files-copy` leaving once the off-site backup has restored (background-work-6, background-work-12); `market_decisions` out of the backup (db-schema-2).
- Blog, announcements, newsletter and campaign attribution: 9 empty tables, three consoles, two sweeps (residue-7); the inherited billing ladder of grants, add-ons and the one-value currency layer (residue-2).
- The old test chat (12 functions, `/t/[token]`, a page that polls every 2 s): it needs five round-trip files rewritten first, and M7's test phone may reuse part of it (residue-8).
- The 12 unused marketing archetypes: the kit for the official site, or residue (residue-12).
- The OpenAI and OpenRouter providers, if no live prompt version names them (not verified, ai-layer-14).
- The AI allowance per tier and the 30-day retention of a run's output (ai-layer-9, ai-layer-10).
- The 132 empty tables of features built ahead of use stay: with `sweeps_with_work()` they cost no request while unused. Deferring finance, the agency area or the CMS is a product call this design does not need.
- Chatwoot leaves by the schedule already decided (residue-5); its rooms' tables are renamed first.

## 11. Path from today

The product stays in service throughout; the only planned interruption is the night window of phase 3.

**The first two weeks, day by day (phases 0 to 2).**

| Day | Work |
|---|---|
| 1 | Owner: Supabase Pro and Small on the existing project. Developer: baseline (reset the statistics, record a home and a case view), `track_planning` on, the gate script refuses `--test` on production's project, loops idle at 30 s, attendance `busy` only while a conversation is open, `clock_beat` at the start of a beat, `sweepWhileUsed` out of the header's read and silent when the mark cannot be read, the backup on its own timer skipping empty tables |
| 2 to 3 | Marks: migration with `case_marks`, `firm_marks`, `bump_marks()` and its triggers, the catalog test in pgTAP 0012 (a table with `case_id` and no mark trigger fails unless exempt by name), the two pulses reading the mark behind `pulse.mode`, the hash-versus-mark round trip |
| 4 to 5 | Header: `firm_attention(org)` asked from the browser when the firm's mark moved or the drawer opens; no read on pathname; the home hands over its answer; the bell follows the mark |
| 6 | Session: `getClaims` in the middleware and the context, 2 s deadline, no sign-out when auth is silent, matcher skips prefetches |
| 7 | `my_viewer()`; entitlements lazy and cached; the viewer handed to the shell |
| 8 | Reference cache with its tag; the case's duplicate reads; airlines read only with the module |
| 9 | `home_top` and the home's own failure message; the setup decided before the home's reads; setup wizards lazy; the icon registry's map |
| 10 | Section 14's database fixes (operator and second factor, audit insert grant, two helpers, the support-visit check); the deploy waits for the gate; the call-count tests |

**Phase 0 · Size and baseline (day 1).** Goal: out of swap, and numbers to compare against. Effort 1 day. Risk low: a restart of minutes. Rollback: the size setting. People notice: pages that took 15 to 60 s or answered 504 answer in seconds. Owner: the plan and the size (about US$40 a month, assumed). Exit: swap in use under 50 MB for 24 h; no `pgrst_db_pool_timeouts` in 24 h; `backup` no longer inside a beat.

**Phase 1 · Nothing recomputed while nothing changed (days 2 to 5).** Items: marks, pulses, header, loops, attendance. Effort 4 days. Risk medium: a table left without a mark trigger shows a stale screen (the defect 0298 fixed for the hash). Held by the catalog test, the hash-versus-mark round trip, a nightly sample that compares both, and the hourly re-read. Rollback: `pulse.mode = hash` and `pending_center.mode = action`, both data. People notice: the header's count is the home's count; a write no longer waits behind the header's poll (ux-data-flow-3). Owner: nothing. Exit, read from the statistics over three days: `case_pulse` and `firm_pulse` mean under 20 ms; calls of the ten attention functions down 80% per signed-in day; service-role requests under 40,000 a day.

**Phase 2 · Session and request path (days 6 to 10).** Items as in the table. Effort 5 days. Risk medium for the session change (a person removed from a firm keeps a valid token until it expires: the membership read by `my_viewer()` on every request still refuses them; the operator console keeps `getUser`); low for the rest. Rollback: `AUTH_LOCAL_VERIFY=0`; each composed read has the old loader behind a setting for one week. People notice: every page starts about 0.6 to 0.8 s sooner from Virginia (estimated: five hops of 120 to 220 ms removed); an auth hiccup no longer looks like a logout; the home shows what waits even when a side card fails. Owner: nothing. Exit: the call-count tests pass at fixed path 1, home 15, case 60, client's link 2; zero `getUser` in the middleware; no 504 `MIDDLEWARE_INVOCATION_TIMEOUT` in a week.

**Phase 3 · Two projects, São Paulo, backup, checked deploy (week 3).** Items: the production project in São Paulo by dump and restore with `auth` and the buckets, the old project becomes development; ledger checksum and `lock_timeout`; the deploy applies migrations after the gate; off-site `pg_dump` and bucket sync, first restore drill; a secrets file per container; the ES256 key in force. Effort 5 days. Risk high for one night: the cutover. Held by a rehearsal on a throwaway project, a read-only freeze during the copy, row counts compared per table, and the old project kept intact for two weeks. Rollback: repoint Vercel and `relogio.env` to the old project (minutes) inside the window. People notice: an announced hour offline at night, then every click faster (a hop of 2 to 5 ms instead of 120 to 220, estimated). Owner: the São Paulo project, Vercel Pro, the backup storage, the date of the window. Exit: median round trip app to database under 10 ms; a restore of last night's dump passes the isolation test; a commit that fails the gate is not deployed (proved once on purpose); no session applies a migration to production by hand.

**Phase 4 · Background work that asks once (week 4).** Items: `sweeps_with_work()` for the 45 five-minute sweeps first, `sweep_runs`, fetch timeouts, three lanes, `LISTEN` wake for the three services, set-based notices, a person's draft run on the VPS, Inngest removed if the owner deleted the app. Effort 5 days. Risk medium: a predicate that says "nothing due" wrongly. Held by the hourly full round and a round trip per journey that already exists. Rollback: `clock.ask_first = false`. People notice: ONE's work starts within seconds of the click on the VPS services; a slow night no longer drops the daily digests. Owner: the Inngest step. Exit: service-role requests on an idle day under 5,000; `sweep_runs` shows no daily sweep missed in a week; beat p95 under 60 s.

**Phase 5 · Ready for a firm of thousands (weeks 5 and 6).** Items: a synthetic firm of 5,000 cases in the development project (invented people only) and the timings of the 24 hot functions; then, by what the timings say: `case_state` behind `firm_cases` and `firm_case_stock`, the page cut before the standing is computed (db-hot-paths-9), `firm_read_cache` for the header's ten, `case_core`, the forecast read from its cache, keyset pages for the three finance lists (ux-data-flow-12), AI content key, prompt-prefix caching, allowance, retention. Effort 9 days. Risk medium: a cached answer served after a missed bump (same guard as the marks, plus the day stamp). Rollback: each cache behind a setting; the functions underneath are untouched. People notice: the list and the home of a large firm answer as a small one's. Owner: the AI allowance per tier; the pilot firm's size. Exit: on the 5,000-case firm, `/casos` first page under 500 ms of database time and `home_top` under 800 ms; case view 25 round trips or fewer.

**Phase 6 · Weight and verification time (weeks 6 and 7).** Items: section 7's items 2 to 7 and the budget ratchet, CI split, template database, lint without the type program, hub functions as files, section 10's removals, `router.refresh()` removed where the action already revalidates (43 of 84 views at most, ux-data-flow-2), a register of temporary things read by `harness:check` (residue-14). Effort 7 days. Risk low; the overlay needs the owner's look. Rollback: per commit. People notice: first load of the home lighter by about 40%; a client's link whose HTML is not a megabyte. Owner: the capture of the overlay; residue decisions of section 10. Exit: CI wall time 12 minutes or less; `/inicio` 450 kB or less, `/c/[token]` 380 kB or less; no public document carries the product catalog.

Total: about 36 working days (1 + 4 + 5 + 5 + 5 + 9 + 7), seven weeks of the developer with the parallel sessions; phases 4, 5 and 6 can overlap across sessions since they touch different files.

## 12. Results expected

| Measure | Today | After this path | Label |
|---|---|---|---|
| Home view: database requests | 36 to 40 server-side; about 67 with header and chrome | 15 or fewer in all | today measured by count (request-fanout); after estimated by counting the composed reads |
| Home view: database seconds | about 18.4 s plus 4.3 s for the header (sum of recorded means, under contention, in swap) | each read once: 2 to 5 s on today's host run alone; target 1.5 s or less on Small | today estimated from measured means (db-hot-paths-3); after estimated from host-facts' 0.1 to 1 s per read alone; the target is assumed until phase 0 measures it |
| Case view: database requests | about 107 to 127 in 13 to 15 hops | 60 or fewer in 5 hops after phase 2; 25 or fewer after phase 5 | measured by count; after estimated by the removals of request-fanout-2 and -3 |
| Case view: database seconds | about 5.6 s for 16 of its calls | about 3.4 s for the same calls, each once | measured means (request-fanout); after derived by removing the repeats |
| Idle home tab per minute | 22 requests, 5.6 s | 3 or 4 key reads, under 0.1 s | today estimated from measured means (live-and-polling); after estimated from plain reads of 2 to 20 ms measured on this host |
| Case tab while ONE works, per minute | 49 requests, 15.6 s | about 30 key reads, under 0.6 s, plus a route read per real change | same basis; the rate of real changes is not measured |
| Idle day of background work | about 70,000 requests; about 609 s | about 4,000 requests; about 60 s | today estimated (background-work) and derived from 29,219 s in 48 days; after estimated in section 6 |
| Memory per pooled connection | 18 MB after the home's reads | about 18 MB: not reduced by this design | measured (host-facts); after assumed equal, since the same functions run. On Small, 20 such connections are 360 MB of 2 GB |
| First-load JavaScript, home | 772 kB | 450 kB or less | measured (route-table.txt); after estimated from sibling routes at 270 to 281 kB |
| First-load JavaScript, case | 758 kB | 650 kB or less | measured; after estimated (dialogs on first open) |
| First-load JavaScript, client's link | 469 kB, plus about 250 kB gzip of catalog in the HTML | 380 kB or less, catalog subset of a few kB | measured; after estimated (`/vaga/[token]` is 302 kB on the same root) |
| CI wall time | 22 min 35 s (verify), 15 min 15 s (database) | about 12 min | measured (measured-extra.md); after estimated from the measured steps |
| Round trip app to database | 120 to 220 ms | 2 to 5 ms | measured; after estimated (same region) |
| Monthly infrastructure | about 0 plus the VPS share | about US$60 to 65 plus the VPS; US$65 to 110 at 50 firms | today assumed (free sizes); after assumed list prices |

## 13. What this design gives up, its risks, what to measure first

**Gives up.** One read per screen and per card: a case stays about 25 to 60 requests, and a write still re-reads its whole route. Cards that fail and stream alone, except the home's three slow ones. A jobs table: 52 claim functions, 173 queue columns and their indexes remain, as does the cost of adding a queue per feature. One place per rule: `case_standing` stays a 30 kB SQL twin of `caseNow`. A smaller catalog: 2,057 functions, 472 and more triggers, the 231 fences, one exposed schema, 732 functions reachable by a signed-in person. A typed boundary. The 26% of migration text that is superseded, except for the hub functions. Streaming of what a model writes. A light front end: MUI, Emotion and client views put a floor near 260 to 300 kB under every page (measured: the lightest dashboard routes and sign-in) and the product catalog stays about 250 kB gzip, cached but parsed.

**Risks.** (1) A missed mark trigger is a stale screen; it is the same class of defect as the hash's hand list, with a cheaper detector. (2) Composed reads run their parts in a row inside one statement under the 8 s limit; if the parts stay slow on Small, `home_top` must be cut in two. (3) Local session checks trade immediate revocation for one token lifetime on ordinary screens. (4) The cutover night. (5) Triggers on 58 tables add a write per transaction to a hot row per firm; bulk imports are guarded by the once-per-transaction rule but must be timed with a portfolio import. (6) This path makes today's shape cheaper to run, so it also makes it easier to keep adding a function, a queue and a trigger per feature.

**Where evolving stops paying.** When the phase 5 measurement shows `case_standing` and the attention functions cost seconds for one firm of thousands of cases even when cached per change (a firm at work changes every minute): then holder and attention must be rows written by the commands, which is a redesign of the read side. When the pilot's clients open their link on phones and 380 kB plus MUI is too slow: `/c` gets its own root without MUI. When there are about 200 firms: marks by Realtime, one jobs table and a worker on a direct connection.

**Measure before committing.** (a) Day 1 on Small: the 24 hot functions alone and together, with `track_planning`, to split planning from execution (the audit could not: db-hot-paths open question). If they fall under 50 ms each, phase 5's caches are not needed. (b) PostgREST's schema-cache load on Small. (c) The `alg` of one access token. (d) How often a case's and a firm's mark really move per hour of ONE's work (live-and-polling open question): it sets what the header costs at a busy firm. (e) The synthetic 5,000-case firm. (f) Bytes per real case during the pilot, for the disk plan. (g) One bundle-analyzer run in CI to attribute the 500 kB between `/tarefas` and `/inicio`. (h) Whether the platform's plan includes a managed daily backup. (i) Whether courts and the DJEN accept only Brazilian addresses, which keeps the worker on the VPS in any design.

## 14. Guarantees kept

**Kept as built (security-and-invariants-11 and the owner's constraints).**

- Isolation by firm: RLS on every table, explicit grants, the firm argument and the membership check in each function. The new tables carry `org_id`, select-only policies and writes through functions; the composed reads are invoker or call functions that check the firm themselves; every new pgTAP file runs two firms. The mark tables are readable by members of the firm only.
- Default-deny privileges and their catalog test; `search_path` on every definer function; the vault and the two custodies (untouched; the dump never carries what `tables.ts` excludes today); hashed tokens; begin under the person, record by the backend around vendor calls; file bytes with no storage policy.
- Rules as tested pure code: no rule moves into the AI or into a new SQL twin. Every vendor behind its adapter, fake and contract test: none is touched. Jobs idempotent: claims unchanged, what is due still recomputed from the data at each beat, in one question. An audit event per mutation: the 422 in-transaction writers unchanged, the 37 separate ones fixed below. Privacy as code: retention of AI output and a wider `erase_person` are added. No paid component, pt-BR only, ONE never moves money: untouched. Autonomy per firm, general management first, a module versioned as data: untouched; two leaks of the module into the core are closed (airlines on the general list, module sweeps for firms without the module). Configuration as data: every switch of this plan is a `platform_settings` row.

**Fixes of the real weaknesses.**

- **security-and-invariants-1, operator not fenced by the second factor.** `is_superadmin()` (0000_init.sql, the flag alone today) also requires `aal2` in the token, so the 36 operator write functions, the 12 tables writable by that policy and the 61 readable across firms all require it at the database. The flag alone moves to a new `superadmin_flag()` used only where an operator still at AAL1 must be recognised: `second_factor_required` (0069 calls `is_superadmin()` to decide that the factor is owed) and the gate that sends them to the factor screen; the other callers are checked one by one before the migration. `requireSuperadmin()` checks the level too, which closes `resetUserMfa`. pgTAP: an AAL1 operator token is refused by a write function and by a direct table write. Day 10.
- **security-and-invariants-7, the support-visit cookie.** `my_viewer()` answers `support_visit` from the verified session id against `impersonation_sessions`; the seven places that trust the marker cookie before service-role work use it (the token pages through a small server helper); the marker becomes display only. Day 10.
- **security-and-invariants-8, audit events.** `insert` on `audit_events` is revoked from session roles; the operator functions write their own event in their transaction; the remaining TypeScript sites write through the server with the actor taken from the verified session, and a failure is logged and retried instead of dropped. Day 10 and phase 6 for the 31 console sites.
- **security-and-invariants-10, two helpers.** `file_is_receipt` loses its grant to session roles (or checks the firm, if a browser caller exists: to verify); `validate_coupon` counts attempts per account and refuses after a limit kept as data. Day 10.
- **migrations-and-tests-6, tests inside production's database.** The gate script refuses `--test` and `--test-only` when the target is the project production uses, from day 1; after phase 3 the suites may run against the development project only.
- **migrations-and-tests-7, the ledger.** Checksum per applied file, `lock_timeout` on every run, and the deploy applying migrations after the gate and before promotion. Phase 3.
- **infra-topology-2, one project for everything.** Two projects in phase 3; production is written by the deploy and the app only.
- **infra-topology-3, the backup.** Outside the project and the vendor, with the `auth` schema and the files, restored every month into the embedded PostgreSQL. Phase 3.
- **infra-topology-10, the unchecked deploy.** Production and the clock ship only after the gate passes; tool versions and region in the repository. Day 10.

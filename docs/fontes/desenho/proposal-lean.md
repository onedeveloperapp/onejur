# ONE · design proposal "lean": cost and operations first

Stance: the cheapest reliable system is the one with the fewest moving parts. Written on 2026-12-08 from the verified audit (192 findings), the facts files and a few read-only checks of the repository.

Labels: **[m]** measured (finding id or facts file), **[e]** estimated (the method is said), **[a]** assumed, to confirm (every price is [a]). "Not verified" where I could not check.

## 1. Thesis

1. The money bill is not what is inflated. Today it is about US$0 plus a shared VPS [a], bought with free tiers that have become the outage: a 426 MB database living in swap and a nine-hour stall on 2026-12-08 [m host-facts]. What is inflated is work done for nothing: about 83% of background requests are polls answered with nothing and 4 to 6% did work [m background-work-1]; about half of the signed-in database time is the header's attention reads and the pulses [m live-and-polling-6]; one home view is 36 to 40 requests [m request-fanout-4].
2. The cheapest reliable topology is three places in one region: one managed Postgres with its auth, storage and HTTP door; one web host; the worker machine that already exists. Nothing else runs.
3. Spend about US$60 a month to end the outage in a week (configuration, no code). Then change only the software that would otherwise force a database ten times larger at 50 firms.
4. Every change must buy a line of a written budget (requests and database-seconds per tab, per view, per idle day; kB per route; minutes of CI), and CI holds the line. What has no measured cost is left alone, even where a clean slate would differ.
5. From scratch I would build the same three places over a narrower database (about 260 tables and 640 functions [e schema and functions auditors]). From today I reach the part of that shape that pays; section 13 says what I leave.

## 2. Topology

### 2.1 Target for 5 firms

| Place | What runs there | Size | Monthly [a] |
|---|---|---|---|
| Supabase, one organization on Pro, São Paulo | **Production**: Postgres 17, PostgREST, Auth, Storage | Small, 2 GB | US$25 plan + 15 compute − 10 credit = US$30 |
| same organization | **Staging**: the pipeline's rehearsal, previews, test firms, manual walks, the only remote target of pgTAP | Micro, 1 GB | US$10 |
| Vercel Pro, functions in `gru1` | The Next.js app, webhooks, the work done right after an answer (`soon`) | 1 seat (deploys go by token from Actions) | US$20 |
| The existing VPS in Campinas: 4 vCPU, 16 GB, 10.3 GB available [m measured-extra] | `worker` (the clock, with the converter and art lanes), `navegador` (isolated), Gotenberg, OpenWA, the edge Caddy; the nightly dump and file sync on its disk (193 GB, 28 used [m]) | ONE uses 2.5 GB real [m]; about 1.8 GB once Chatwoot leaves [e: 2.5 − 0.725] | price not in the facts; US$15 to 25, shared with another product |
| One S3-compatible bucket at a second vendor (not a Cloudflare service) | Second copy of the dump and the files | under 5 GB | under US$1 |
| GitHub Actions | CI and the one pipeline | minutes not verified | not verified |
| By use, behind their adapters, unchanged | Anthropic, Resend, Asaas, Meta, D4Sign | | usage |

**Total: about US$61 a month plus the VPS [a].** Today: about US$0 plus the VPS (Supabase's free size; Vercel Hobby, which the repository's own doc calls non-commercial [m infra-topology-8]; which Supabase plan the project is on is not verified).

What goes: Inngest, now (it holds no function [m infra-topology-7]); the Chatwoot stack with its own Postgres and Redis on the owner's date (from 2027-01-02; frees 725 MB [m measured-extra]); the three polling loops (they become lanes of the worker); the us-east-1 project 30 days after the cutover; the `backups` and `firm-files-copy` buckets once the off-project copy has passed a restore drill.

Not bought at this size: point-in-time recovery (about US$100 [a]), a read replica, Redis, a queue service, a job-runner vendor, a tracing service, a second region, Realtime as a dependency.

Two choices that have a cheaper-looking alternative:
- **Managed Postgres, not Postgres on the VPS.** Auth, storage, upgrades and daily backups would become the one developer's work; US$40 a month costs less than that attention.
- **Vercel Pro, not the app on the VPS.** US$20 keeps the screens up when the single VPS is down and gives rollback and previews. The app on the VPS (one place and US$20 less) is in section 10 as the owner's alternative; it makes the VPS the single point of failure for the screens too.

The VPS is not short of memory or CPU [m measured-extra: the limits are ceilings; the clock stack uses 712 MB], so no days go into collapsing five containers into one. What they cost is database requests (28% of all requests [m infra-topology-4]), one secrets file given to all four, and a forced recreate at every deploy [m infra-topology-5]. Those are fixed in sections 6 and 9.

### 2.2 At 50 firms (150 to 250 people; 250,000 cases if each firm holds 5,000)

Capacity, all [e]: data per case 100 to 230 KB (the tables that grow per case hold about 7 MB for 30 heavily exercised cases [m db-facts]: an upper bound, to be measured on the pilot firm's import), so 25 to 60 GB of database; files 0.29 MB each [m: 16.7 MB / 57], 10 per case [a], so about 700 GB. Load under this design: 250 visible tabs × 3 mark reads a minute = 12.5 requests/s at 2 to 6 ms [m plain reads on today's host]; 4 page views/s at the 150 ms budget = 0.6 database-seconds per second. Under one core; memory for the hot set sizes the instance.

| Item | Change | Monthly [a] |
|---|---|---|
| Supabase production | Medium, 4 GB; disk and storage beyond the plan's allowance | US$25 + 60 − 10 + 10 to 25 = US$85 to 100 |
| Supabase staging | unchanged | US$10 |
| Vercel Pro | usage beyond the included amount | US$20 to 40 |
| VPS | a machine of ONE's own (owner's decision); OpenWA at 300 to 500 MB a number [a infra-topology-12]: 10 numbers fit | US$15 to 25 |
| Resend; off-vendor bucket | paid tier; about 700 GB | US$20 + 5 |
| **Total** | | **about US$155 to 200** |

The same 50 firms on today's software: polling alone asks 24 to 48 database-seconds per second [e live-and-polling-5, an upper bound from means on the swapping host]: an 8 to 16 core instance, US$410 to 960 a month [a]. That difference, not today's bill, is what this design buys.

### 2.3 At 200 firms

Supabase Large or XL (8 to 16 GB, US$110 to 210 [a]) with 100 to 230 GB of disk and about 3 TB of files (US$70 to 90 [a]); PostgREST's pool from 10 to 30; `audit_events`, `ai_runs`, `notifications` and `wa_messages` partitioned by month; a second worker process (claims are skip locked, so replicas are a deployment change [m infra-topology-12]); a 32 GB machine for the WhatsApp Web gateway, priced into the tier that allows it; N browser contexts for filing. Decisions that open only then: point-in-time recovery, the app on a machine of ONE's own if Vercel's usage passes about US$100, moving the 52 embedded queues into one table, push instead of the one-row poll. Estimate: US$400 to 700 a month [a], before AI, which grows with cases and needs an allowance per tier (section 8).

## 3. Database

**From scratch** I would take the schema auditor's shape: a schema per domain with one exposed, one jobs table, one outbound ledger, marks kept on write, a stored case state, cubes instead of raw decisions. **From today** I change in place only what a budget line needs.

**Schemas.** `public` stays: moving 313 tables and 2,057 functions (db-schema-5, effort large) buys a shorter PostgREST cache load, whose 77.8 s was measured on a host in swap and whose link to the layout is an inference [m db-schema-5]; it is measured again on the new host first. One new schema, `ops`, never exposed: marks, the read cache, the sweep table and its runs. One more, `analytics`, never exposed and outside the nightly dump.

**Read side: stored versus computed.**
- *Stored on write: marks.* `ops.firm_marks(org_id, topic, rev, changed_at)` and `ops.case_marks(case_id, org_id, rev, changed_at)`, bumped by one generic row trigger that writes at most once per transaction, attached to each table a screen shows and declared `update of` the columns a person sees, so a worker's claim never bumps [live-and-polling-7]. Which table bumps which topic is data (`ops.mark_tables`); a pgTAP catalog test refuses a table with `case_id` that has neither the trigger nor a line on an exemption list [live-and-polling-12]. Topics: attention, cases, inbox, work, finance, filing, content, site.
- *Stored on first read: the heavy read models, keyed by mark.* `ops.read_cache(org_id, key, scope, rev, payload, fresh_until)`. A screen function asks the cache; on a miss it runs today's tested function once and stores the answer. `scope` is the viewer for the `my_*` reads and the role for the rest; `fresh_until` is five minutes at most, for what changes with time alone. "Computed three to five times per view and again on timers" [m db-hot-paths-3] becomes "computed once per change per firm", without rewriting the ten attention functions as maintained tables, so nothing can drift. Erasing a person bumps the firm's marks; a daily purge drops rows behind their mark.
- *Stored per case: who holds it.* `case_state(case_id, org_id, holder, why, step, step_since, due instants, computed_rev)`, written by the advance that already visits a case after every change. First cut: written from `case_standing` itself, one case at a time, so the rule does not change; lists, the stock and the board read rows through an `(org_id, holder, step)` index, and what depends on the hour is an instant compared in the query. Making TypeScript the only implementation (db-hot-paths-7) is a later, optional step.
- *Stored at billing events:* the firm's entitlements as jsonb with `valid_until` (db-hot-paths-11).
- *Appended when ONE acts:* `one_work_ledger` with a monthly rollup, in place of the 40-select union over 35 tables (db-hot-paths-12).
- *Computed on read, on purpose:* a single case's own cards, search and free filters over `case_state`, rare reports.

**Jobs.** The 52 embedded queues stay: the subject row stays the truth and rule 6 (what is due recomputed from the data) is kept to the letter. What changes is the question. `ops.sweeps(key, every, probe_sql, last_run_at, module_key, enabled)` holds a row per sweep; `work_due()` runs each due sweep's probe (the queue's own partial-index predicate inside an `exists`, or weaker: it may say yes wrongly, never no) and returns the keys with work, in one statement. A sweep with no probe counts as always due. `ops.sweep_runs` keeps a row per run that worked or failed, 30 days. New kinds of work go to one `ops.jobs` table instead of new queue columns, so the count stops growing.

**Functions.** About 15 new: `my_viewer`, `my_marks`, `my_attention`, `screen_home`, `screen_home_more`, `case_top`, one per case tab, `client_link_view`, `work_due`, the bump trigger, the cache's get and put, `refresh_case_state`. Removed: five of the seven hash pulses, about 21 of the 25 unreached functions (the four operator write paths stay [db-functions-14]), `record_ai_spend`, the old panel's sync functions on its date.

**Triggers.** They grow: 472 [m] plus about 110 mark triggers [e: the 56 tables of `case_pulse` plus the other screens' tables], all one function. The 231 support-visit triggers stay: their cost was never measured and about 22 functions rely on them alone [m security-and-invariants-6].

**Policies.** Same count (323 live [m]); the 167 that call `is_org_member(org_id)` per row become `org_id = (select current_org_id())`, evaluated once per query, by one generated migration proved by the two-firm suite (db-schema-6, effort small).

**Settings.** Unchanged in the database (rule 4); the server caches reference tables (section 4).

**Analytical data.** `market_decisions` is 58.9 MB of the 146.8 MB database and 64% of all index bytes [m db-schema-2]. It moves to `analytics` and leaves the nightly dump (public data that can be read again); the case card reads the daily cube instead of aggregating at request time (1,666 ms [m]). Raw decisions go to compressed files in storage when the table passes 2 GB.

**Object counts expected** [e], with the from-scratch figure for contrast:

| | Today [m] | After this path | From scratch [e auditors] |
|---|---|---|---|
| Tables | 313 | about 315 (minus `notice_optins`, 2 file-copy tables, 4 of the old panel's; plus 9) | about 260 |
| Functions | 2,057 | about 2,030 | about 640 |
| Exposed to a signed-in person | 732 | about 695 (36 needless grants and 2 helpers revoked) | 10 to 25 |
| Triggers | 472 | about 580 | about 260 with marks |
| Indexes | 995 | about 960 (46 redundant out [db-schema-11], about 10 in) | about 740 |
| Policies | 323 | 323, rewritten | about 260 |

The counts barely move, on purpose: a connection caches only what it touches [m db-schema-5], and 132 empty tables are the owner's plan. What must cost nothing while unused is their polling, and the probes do that.

## 4. Request path

The server keeps supabase-js over PostgREST with the person's session under RLS (request-fanout-14: keep). Direct SQL from the web functions is not adopted: in one region a round trip is a few milliseconds, and 1,967 call sites would have to move [m infra-topology-1]. The count of requests is what falls.

**Session check.** The middleware verifies the access token locally with `getClaims` against the project's published key (one ES256 key exists [m measured-extra]; whether today's tokens are signed with it is not verified). Zero network calls per request; refresh on expiry with a 2 s deadline. When the auth server does not answer, the page stays with a notice: nobody is sent to sign-in by a timeout [request-fanout-5]. The matcher skips prefetches and paths that need no session [request-fanout-12].

**Viewer.** `my_viewer()`, no argument (one firm per person): membership, firm, modules, profile, finance level, plan and stored entitlements, second factor owed, and `support`, read from `is_impersonated()`. It replaces five round trips in three hops [m request-fanout-6] and goes out beside the screen's read, so a page is one hop. The shell's client components take name, e-mail, firm, plan and announcements from it [request-fanout-9].

**Round-trip budget** (database requests from the server unless said):

| Kind of request | Today [m request-fanout] | Budget |
|---|---|---|
| Full page | 7 fixed + the page (home 36 to 40) | 2; 3 where a slow part streams |
| Case screen | 107 to 127 | 60 after the first step; 4 at the end, plus 1 per tab on first open |
| Soft navigation | auth + 5 + the page + about 20 of the header | 2 |
| Server action | auth + 5 + write + the whole route again | 1 viewer + 1 write + 1 part |
| Page by token | 16 to 18, the token resolved 16 times | 1 (`client_link_view`), plus a signed logo address cached per firm |
| Header | 20 to 24 through a server action, each minute and navigation | 0 from the server: it rides the tab's one mark poll |

**Caching.** Reference tables (modules, platform settings, courts, court systems, airlines, PSCs, piece kinds, acts, areas) through Next's own data cache for 10 minutes, with a tag the operator's write clears [request-fanout-10]; no cache service is added. Per-firm data is never cached on the server: `ops.read_cache` is the one cache, keyed by mark, inside the database's isolation. `staleTimes.dynamic` 30 s on the client router, corrected by the mark.

**Writes.** An action revalidates its own page, never `"layout"`, and the view does not also call `router.refresh()` (up to 43 views do both [m ux-data-flow]). Reads stop going through server actions, which Next runs one at a time in the queue of the person's writes [m ux-data-flow-3]: the header and the search read from the browser under RLS, as the pulses and the bell already do.

## 5. Liveness

**How a screen learns.** One poll per visible tab: `my_marks()` returns the firm's topic revisions, the open case's revision and the person's unread count in one primary-key read. The client hook stays as built (hidden tabs silent, one ask in flight, 20 s idle, 1.5 s after an action). The header's badge, the bell and the screen all hang on that one answer. No websocket: at 250 tabs the one-row poll is 12.5 requests a second and costs less than one idle tab does today. Push over Supabase Realtime is held back as an option for the attendance at 200 firms, because it adds a quota and a socket per tab.

**What a change re-reads.** The part whose topic moved, through its own function; the first paint is one server read. Until a screen is split into parts (phase 4), a moved mark still refreshes the route, but each read behind it is a cache hit unless its own topic moved. A client's visit to their link is recorded apart from the rows a mark covers, so the firm's open case stops re-reading itself every 10 s [m ux-data-flow-8]. `fresh_until` makes a visible tab re-read once when a wait may have become late with no write.

**When a read fails.** A part keeps its last data and says since when; it never becomes an empty list. The home does not depend on `firm_today` [ux-data-flow-7]. `client_link_view` answers each section with its own ok flag, and the head never counts as done what was not read [ux-data-flow-5]. The attendance composer keeps its text per conversation outside the data tree [ux-data-flow-6]. A failed mark poll backs off to 60 s and says so after two misses.

## 6. Background work

**One worker, three lanes.** The clock process becomes `worker`: every 60 s it asks `work_due()` once and runs only the sweeps named, in three lanes (messages and notices; AI; maintenance), each call with a 15 s timeout, so a draft or a dump never holds a message [background-work-4]. The converter and the art drawer become lanes of it: Chromium for arts starts at a job and closes after ten idle minutes; Gotenberg stays up (7.5 MB real [m]). `navegador` stays its own container, since it handles a lawyer's court login, with its own key file.

**Waking.** Phase 0: the three loops back off to 60 s when idle and return to 5 s for ten minutes after any work (about 45 thousand requests a day gone [e background-work-2]). Phase 3: the functions that create work only the VPS can do (letterhead, art, court batch, login check) call `pg_notify`; the worker and `navegador` each hold one listening connection: under a second, with the 60 s poll as the net. A lost notice costs latency, never work. Whether the session pooler passes LISTEN from the VPS is not verified; if not, the adaptive poll stays and nothing else changes.

**Schedules.** `last_run_at` per sweep: a beat that overruns delays a daily sweep, never drops it [background-work-7]. A module's sweeps run only for firms that have the module (the owner's rule of 2026-12-05) [residue-3]. The client-notices sweep becomes one set query over all firms keyed by indexed instants, not a call per firm [db-hot-paths-13].

**The work a person waits on** stays in `soon`, on the web host, as rule 6 says; the routes that start a draft declare their `maxDuration` (which limit applies to `after()` on Pro is not verified). No event goes to a runner.

**The fallback on the web host** (a platform decision) stays, tamed: the beat mark is written when a beat starts and refreshed while it runs; a mark that cannot be read no longer counts as silence; the fallback asks `work_due()` first and runs only the sweeps that serve what people wait on [background-work-5, live-and-polling-8].

**What an idle day costs.** Today about 70 thousand requests [e background-work] and about 608 database-seconds [m: 29,219 s of polls and loops over 48.04 days]. Budget: at most 5,000 requests and 60 database-seconds [e: 1,440 `work_due()` calls at about 30 ms, 288 beat marks, about 900 calls of the capture that reads the DJEN, about 200 scheduled runs]. Per firm per idle day: no statement that names the firm.

## 7. Front end

**Rendering model.** Kept: a server loader feeding a client view (288 of 407 files are client [m frontend-weight-4]). Converting them to server components is not proposed: MUI is client code wherever it is composed, so the gain needs the styling system replaced, a cross-screen visual change that needs the owner's canvas. What changes is structural and invisible:
- The mount gate and the white overlay go, so the server's HTML is the first paint [frontend-weight-1, ux-data-flow-10], after a visual check for a flash.
- Three root layouts by route group: public site, pages by token, logged area. The site and the token pages lose the menu state, the toast provider and the product catalog. Public pages become static with revalidation by tag (today every route is dynamic [m measured-extra]); no loading boundary above a public page, as the marketing rule says.
- The home streams in two parts (what waits for a person first; numbers and timeline after). The case reads its top and the open tab; another tab's data and code load on first show and stay mounted, which keeps the canvas of 2026-11-25 (nothing typed is lost, anchors find a card). Each part has its own error state.

**Styling.** MUI with Tailwind and the tokens, unchanged; palette, logo and type untouched. About 1,190 lines of override CSS for components never rendered are deleted [frontend-weight-9].

**Strings.** The catalog is picked per root layout: the site gets `marketing` (23 KB [m frontend-weight-2]); the token pages get the keys their files use, picked at build (that the catalog script can map keys to files is not verified); the logged area keeps the product namespace, once per full load, until it is split by domain.

**Icons.** The menu maps its about 42 names explicitly; the registry of 431 leaves every dashboard page [frontend-weight-3]; 686 unused icon files are deleted [residue-6].

**Budgets**, First Load JS in gzip kB, from the route table CI already prints:

| Route | Today [m measured-extra] | Budget [e] | From scratch, no MUI [e frontend auditor] |
|---|---|---|---|
| Public home | 201 | 150 | 115 |
| `/c/[token]` | 469 | 280 | 150 |
| `/auth/sign-in` | 302 | 250 | |
| `/inicio` | 772 | 480 | 220 |
| `/casos/[id]` | 758 | 520 | 290 |

The budgets are estimates from measured parts (the icon registry about 180 to 250 kB on sources; the setup wizards and add-menu panels imported statically). The rule that holds them is a ratchet: after each step the budget file takes the measured value, and CI fails a route that grows by more than 5 kB.

**While a page loads:** the shell and the page's skeleton from the first bytes, then the part that asks something of the person, then the rest. **When a part fails:** its own message with a retry and the last data with its time; never a blank page for one read of thirty [m ux-data-flow-4], never "nothing owed" for a read that failed.

## 8. AI layer

Measured: 1,077 model runs in seven weeks; the cost is the database work around them (132 polls per run [m ai-layer-1]), not tokens.

- **Queues.** The 13 AI claim functions become probes of `work_due()`: no model work, no call. They run in the worker's AI lane with a cap per firm, so one firm's import does not hold another's reply.
- **Lanes.** Interactive stays in `soon` on the web host; text a person waits for (a suggested reply, a summary) is streamed (`streamChat` has one caller today [m ai-layer-5]). Background is the worker. A batch lane is not built now: with 772 runs kept, the saving is small [m ai-layer-8]; it becomes a column on the task when sweep-only volume justifies it.
- **Idempotency.** An index on `ai_runs(org_id, task, prompt_version, input_hash)`; `start_ai_run` answers with the succeeded run of the same content before any call, so a worker cut between finish and record does not pay twice [ai-layer-2].
- **Round trips.** `finish_ai_run` records, prices and applies in one transaction; immutable prompt versions are cached in the worker. Target 3 per run, from 4 to 6 [m ai-layer-7].
- **Caching at the provider.** System prompt and schema as a marked prefix, stable content first, cache tokens recorded and priced in the ledger before it is turned on [ai-layer-3]. Rates and savings are read from the provider's current price list, not from memory: to confirm.
- **Budgets.** A monthly allowance per tier as data, checked in the claim: a warning at 80%; at the limit the background lane waits and the interactive lane hands the work to a person, said as such [ai-layer-9]. The amounts are the owner's.
- **Retention.** A run keeps its output while an approval waits or for 30 days; then the domain row is the only copy, and `erase_person` reaches conversation, interview and draft runs too [ai-layer-10].

## 9. Engineering

**Code organization.** No move to vertical slices: it buys no budget line. Three rules for new and touched code: a loader reads each fact once and passes it down [request-fanout-3]; one `action()` wrapper (session, firm, support fence, result, revalidation) [code-organization-4]; a module's code is reached through the registry only, held by lint [code-organization-9].

**Types.** One generated file of table and function types from the embedded database CI already starts, checked for freshness. It replaces the dead Drizzle mirror [code-organization-6] and, over time, `check:db-refs` and the 22 tests that parse SQL [migrations-and-tests-4].

**Migrations.** A ledger with a checksum per file and `lock_timeout` on every DDL [migrations-and-tests-7]. A squash at a cut number into a baseline plus one repeatable file per function, policy and trigger, proved equal to the old chain by a catalog comparison in CI and stamped on the hosted ledgers without touching a product table [migrations-and-tests-1]. Removals come after the squash, as ordinary migrations.

**Tests.** pgTAP in 4 workers, each on a copy of a migrated template, with one shared two-firm fixture; node as the default vitest environment; lint without the type program [migrations-and-tests-2, -3, -10]. The embedded runner takes its data folder and port from the session and removes its cluster (52 clusters, 9.7 GB, sit on disk [m migrations-and-tests-11]).

**How CI enforces the budgets** (one file, `budgets.json`):
1. *Requests per screen:* a test per loader counts calls on a counting client and fails above the budget [request-fanout-13].
2. *Database work per view:* in the round-trip job, on the embedded Postgres, `pg_stat_statements` is read before and after one home, one case and one token view; statements and buffers touched (stable on a noisy runner, unlike milliseconds) are compared with the budget.
3. *Idle tab:* a fake-timer test of the hook (3 asks a minute visible, 0 hidden) and a pgTAP test that `my_marks()` reads only the mark tables.
4. *Idle beat:* with two fixture firms and nothing due, one beat of the worker makes at most 3 statements; a sweep that calls the database on an idle beat fails the registry test.
5. *Bundles:* the route table against the ratchet.
6. *Catalog:* counts of exposed functions, triggers and indexes may not grow without a line in the budget file; a function with no caller fails.

**CI and deploy: one pipeline.** `verify` and `database` in parallel; then migrate staging; migrate production; deploy the app; ship the worker, recreating only the containers whose bundle changed. The deploy waits for CI [infra-topology-10]; the Vercel CLI is pinned and the region is in `vercel.json`. Today a push is live in 7 to 10 minutes with no check [m]; gated on today's CI it would be about 30. Target: CI 12 minutes at most (the typecheck's 13 min 41 s is the wall [m]; splitting the program and deleting 686 icon files is expected to halve it: not measured), live in 22.

**Environments.** Local: the embedded Postgres, one cluster per session. Staging: the Micro project; previews point at it; `--test` runs only there. Production: its own project, reached only by the pipeline [infra-topology-2].

**Secrets.** Two stores, as today, with a check instead of a habit: the deploy compares the names and an 8-hex fingerprint of each key between Vercel and the VPS and fails on a difference. On the VPS three files instead of one: `worker.env`, `navegador.env`, nothing for Gotenberg.

**Backups and restore.** Supabase's managed daily backup is the first restore path (whether today's plan has one is not verified; Pro does [a]). Second path, off the beat: a nightly `pg_dump` from the VPS, custom format, `public` and `auth`, without `connection_secrets` and `test_chats` (as `tables.ts` already rules) and without `analytics`; and a sync of the `firm-files` bucket in which an erasure reaches the copy (the rule 0205 got right). Both land on the VPS disk and in the off-vendor bucket; 14 daily and 8 weekly are kept. One object a night instead of about 311 uploads [m background-work-6]. A restore drill each month into an embedded Postgres 17 with a row-count check, its time recorded. Recovery point 24 hours; recovery time to be measured by the first drill.

## 10. What leaves

**Safe now** (no product behaviour changes):
1. Inngest: `packages/jobs`, `/api/inngest` and its public prefix, the deploy's sync step, the dependency in two packages, 30 test mocks, the environment names [background-work-11, residue-10, infra-topology-7, code-organization-13]. One click of the owner's account first: delete the app at Inngest.
2. The Drizzle mirror: `packages/db/src`, drizzle-orm and drizzle-kit, both configs, `db:schema:pull`, the "ORM: Drizzle" lines; the package stays for migrations and pgTAP [db-schema-13, code-organization-6, residue-9, migrations-and-tests-12].
3. 686 unused icon files, and the registry of 431 replaced by an explicit map [residue-6, frontend-weight-3, -13].
4. Six dependencies with no import, 522 lines of their CSS, about 1,190 lines of override CSS [frontend-weight-9, -10, residue-11].
5. Unreachable source files that are in no catalog: 9 data-grid cells, the dead chart files once one type is moved, 6 others [residue-12, code-organization-14].
6. The previous product's documents and config: seven docs, the flyee.club lines of `DEPLOY.md` and the billing README, `.vercelignore`, Stripe and Inngest names in `.env.example`, the "MUI X Premium" comment, tracked `.next-verify` files, the FlyeeClub auth templates (set right in the new project) [residue-13, infra-topology-13].
7. In the database: `notice_optins` [db-schema-10]; about 21 unreached functions and `record_ai_spend`, with their pgTAP lines [db-functions-14, ai-layer-14]; 2 duplicate indexes and 6 that are a prefix of a unique one [db-schema-11]; about 36 needless grants [db-functions-5].
8. The kit's app templates and never-started bot in `packages/atendimento`; its deploy files move to `infra/` [code-organization-13].
9. In the request path: the per-request await of `org_entitlements` [request-fanout-7]; the shell's browser re-reads of what the layout holds [request-fanout-9]; the repeated reads of one case view [request-fanout-3]; the home's reads at every setup step [ux-data-flow-11].
10. The pgTAP run against the database production uses [migrations-and-tests-6]; ESLint's typed program [migrations-and-tests-3]; the second migrate-from-zero in CI [migrations-and-tests-9].
11. The mount gate and the white overlay, after a visual check [frontend-weight-1, ux-data-flow-10].
12. Once the off-project copy has passed a restore drill: the per-table archives of the `backups` bucket; `firm-files-copy` with its two tables and sweep [background-work-6, -12].

Not proposed: the hook's 55 KB per edit (refuted [migrations-and-tests-8]); deleting from the list of 280 functions (wrong as a removal list [residue-4]); deleting the 132 empty tables (the approved plan).

**Decisions of the owner:**
- Supabase Pro in São Paulo with two projects and their sizes; Vercel Pro, or the app on the VPS (both purchases already on the waiting list).
- Where the off-vendor copy lives; whether point-in-time recovery is bought before 200 firms.
- A VPS of ONE's own instead of the one shared with another product (it holds the service-role key and `VAULT_KEYS`).
- The inherited commercial stack: the one-time access ladder, coupons, currency layer, blog, newsletter, announcements, attribution [residue-2, -7]: kept, parked or cut.
- Feature packs with empty tables (finance 25 of 33, agency 24 of 30, the CMS 9 of 9 [db-schema]): this design makes them cost nothing while unused; parking their functions is the owner's call.
- Raw market decisions: out of the backup, since they can be read again [db-schema-2, background-work-10].
- The old test chat (removable only after five round-trip tests are rewritten [residue-8]), given that M7 brings back the attendant's test phone.
- The AI allowance per tier; whether an identical public DJEN text may be read once for all firms [ai-layer].
- WhatsApp Web priced into a tier [infra-topology-12]; the 12 unused marketing archetypes (the kit for the official site); the Gemini key in production [ai-layer-13].
- A slower deploy (gated on CI); case tabs loading on first open.
- Replacing MUI and Emotion: not proposed here; if ever wanted, a canvas first.

## 11. Path from today

The product stays in service throughout; every phase is small commits behind the gated pipeline. Effort in working days of the one developer with the sessions. Total about 58 days.

**Phase 0 · Stop the waste, close the open doors (4 days, no purchase).**
- Items: loops back off when idle; the header reads on a 5-minute timer and on opening its drawer, never per navigation, with an in-flight guard; the bell stops calling the auth server; the attendance pulse is fast only while somebody writes [live-and-polling-9]; beat mark at the start, unreadable is not silent; the backup skips empty tables and `market_decisions` and leaves the 03:00 beat's lane; middleware deadline, no sign-in redirect on a timeout, matcher skips prefetch; the remote gate refuses tests on production's database; the deploy waits for CI, CLI pinned; the security fixes of section 14 (operator second factor, audit insert, two helpers); removals 1 to 10.
- Risk: low. Rollback: revert the commit; for a database fix, a migration that restores the previous body.
- People notice: fewer stalls; until phase 2 the header's badge may be up to five minutes behind.
- Owner: delete the Inngest app; accept deploys of about 30 minutes for a few weeks.
- Exit: the three loops' claim calls under 5,000 a day (about 47 thousand today [e]); calls of the ten attention functions per signed-in day down by 70%; no deploy on a red CI.

**Phase 1 · Move house (4 days, plus about one hour read-only).**
- Items: two projects in São Paulo; restore schema, data, `auth` and the stored files; auth addresses, SMTP, ONE's e-mail templates, signing keys; repoint Vercel and the VPS key files; the pipeline applies migrations (checksum, `lock_timeout`) to staging, then production; nightly dump, file sync and the first restore drill; a week of `pg_stat_statements` with planning time on; the old project kept read-only for 30 days.
- Risk: medium (a cutover). Rollback: inside the window, repoint to the untouched old project; after it, the old project is fallback data only.
- People notice: one new sign-in; every page faster (a round trip from 120 to 220 ms [m] to a few ms [e]); no more 8 s cancellations.
- Owner: the two purchases; the choice of the off-vendor bucket.
- Exit: zero swap on production; no pool timeout in a week; a restore drill done, its time written; no development session holds production's keys.

**Phase 2 · Marks, header, identity (7 days).**
- Items: mark tables, trigger and catalog test; `my_marks`; the seven pulses read marks; `ops.read_cache`; `my_attention` and the header on the tab's poll; the home stops repeating reads; `my_viewer` and `getClaims`; stored entitlements; initplan policies; the client's visit recorded apart.
- Risk: medium: a table missing its trigger is a stale screen, bounded by the catalog test and `fresh_until`. Rollback: a setting switches the hook back to the hash pulses, kept for two weeks.
- People notice: screens and badge current within 20 s as today; no write waits behind the header; faster navigation.
- Owner: nothing.
- Exit: an idle home tab is 3 requests and under 20 ms of database time a minute; before a page's own reads, 0 auth calls and 1 database request (2 and 5 today [m]).

**Phase 3 · The worker (6 days).**
- Items: `ops.sweeps` with probes for the 72 sweeps that run every 5 to 15 minutes [m background-work], `work_due`, `last_run_at`, `sweep_runs` with an `/admin` view; lanes and timeouts; converter and arts as lanes; the wake by notice if the pooler allows; module-only schedules; notices as one set query; three key files; recreate only what changed; the fallback tamed; AI idempotency, one-transaction finish, cap per firm.
- Risk: medium: a probe that says no wrongly would lose work. Each probe has a pgTAP test against its claim function, and for two weeks the worker also runs every sweep unprobed once an hour and logs any work a probe missed. Rollback: `enabled = false` returns a sweep to always due.
- People notice: letterhead, art and filing start as fast as today or faster; one firm's draft no longer holds another's message.
- Owner: nothing.
- Exit: an idle day under 5,000 requests and 60 database-seconds; nothing found by the hourly unprobed run in 14 days; no daily sweep skipped in a month.

**Phase 4 · Screens to their budgets (12 days).**
- Items, in order: the client's link as one function with section flags (2); the home in two parts with per-part errors (3); the case: repeated reads out (to 60), then top plus tab on first open (6); the books' lists by keyset pages [ux-data-flow-12] (1); the call-count tests.
- Risk: medium to high on the case (73 files). Done tab by tab; the old loader of a tab stays until the round-trip suite proves the new read. Rollback: per tab.
- People notice: a case opens in a fraction of the time; a failed part says so in place; a tab shows its skeleton for a moment on first open.
- Owner: a yes to tabs loading on first open (the tabs canvas is theirs).
- Exit: `budgets.json` holds home 3, case 4 plus 1 per tab, token page 1; a test of a failed read per part.

**Phase 5 · The read side at scale (9 days).**
- Items: `case_state`, with lists, stock and board reading it; `firm_cases` by keyset [db-hot-paths-9]; `one_work_ledger`; `market_decisions` to `analytics` and the case card on the cube; a load test on staging with a synthetic firm of 5,000 cases.
- Risk: medium: stored state can drift. `computed_rev` against the case's mark, an hourly reconcile of cases whose mark is ahead, and the existing comparison test stays. Rollback: a setting returns the lists to computing.
- People notice: `/casos` and the home stay fast as the firm grows.
- Owner: whether raw market decisions need a backup.
- Exit: on staging with 5,000 cases, a home under 150 ms and a `/casos` page under 100 ms of database time, inside their buffer budgets.

**Phase 6 · What ships to the browser (8 days).**
- Items: three root layouts; static public site; the catalog pick; the icon map; panels, wizards and tab code on first use; the overlay out; dead CSS out; the bundle ratchet.
- Risk: low to medium (a flash at hydration); walked at three widths before each ships. Rollback: per commit.
- People notice: the client's link opens faster on a phone; the first paint is content, not white.
- Owner: nothing, unless the walk shows a visible change.
- Exit: the route table within `/c/[token]` 280, `/inicio` 480, public home 150; a token page's HTML without the product catalog.

**Phase 7 · The engineering loop (8 days).**
- Items: the squash and repeatable files; pgTAP in 4 workers with the shared fixture; the typecheck split; node as vitest's default; generated types; the register of temporary things; checks for unused dependencies and unreached functions; the runner's cleanup.
- Risk: medium (the squash's equivalence): a zero catalog difference in CI before any ledger is stamped. Rollback: the old chain stays in git; the stamp is one row.
- People notice: nothing directly; changes arrive checked within 22 minutes.
- Owner: nothing.
- Exit: CI 12 minutes, push to live 22, a function change is a one-file diff, the local database suite under 5 minutes.

**On the owner's date (from 2027-01-02; 1 day):** the old panel's four containers stop, `chatwoot_rooms` and its members table are renamed (ONE's own rooms use them [residue-5]), the sync code leaves.

## 12. Results expected

| Measure | Today | After | Basis |
|---|---|---|---|
| Home view: database requests | 36 to 40 from the server; about 67 with the header and the browser's chrome [m request-fanout] | 3 from the server + 1 mark read | budget, held by the call-count test |
| Home view: database seconds | 18.4 s + 4.3 s for the header, by the sum of means on the swapping host [m means, e sum]; 0.1 to 1 s per read run alone [m] | under 0.03 s when nothing changed since the last compute; 1 to 2 s for the first view after a change until phase 5; then under 0.15 s | [e]: 3 key reads at 2 to 6 ms; 20 reads at 80 to 300 ms run alone; the last is a target to measure |
| Case view: database requests | 107 to 127 [m request-fanout-2] | 60 after phase 4's first step; then 4, plus 1 per tab on first open | budget |
| Case view: database seconds | at least 5.6 s for 16 of its calls [m means]; the whole not measured | under 0.3 s | target, to measure in phase 4 |
| Idle home tab, per minute | 20 to 22 requests, 5.6 s [e on measured means, db-hot-paths-5] | 3 requests, under 0.02 s | [e]: key reads at 2 to 6 ms |
| Idle day of background work | about 70 thousand requests [e]; about 608 database-seconds [m derived] | under 5,000 requests; under 60 s | budget [e], held by the idle-beat test |
| Memory per pooled connection | 18 MB after the home's reads [m]; ten of them 180 MB of 426 MB, 42% [e] | 18 to 20 MB on a connection that computed, 2 to 3 MB on one that only read marks and the cache [e]; under 200 MB of 2 GB, 10% | [e]; this design does not narrow the functions, it buys the memory |
| First Load JS, home | 772 kB [m] | 480 kB | [e] |
| First Load JS, case | 758 kB [m] | 520 kB | [e] |
| First Load JS, client's link | 469 kB, plus about 250 kB of catalog in the HTML [m; the catalog on the wire not re-measured] | 280 kB, catalog under 40 kB | [e] |
| CI time | verify 22 min 35 s, database 15 min 15 s, in parallel [m] | 12 minutes | target; the typecheck split is not measured |
| Push to live | 7 to 10 minutes, no check [m] | 22 minutes, checked | target |
| Monthly infrastructure bill | about US$0 + the VPS [a] | 5 firms about US$61 + the VPS; 50 firms US$155 to 200; 200 firms US$400 to 700 | [a] |

## 13. What this design gives up, its risks, what to measure first

**Gives up.**
- A server-only database path: PostgREST stays, about 695 functions stay reachable by a signed-in token (their in-body checks are the fence and were found sound [m security-and-invariants-3]), and the schema-cache load stays unknown until measured.
- One jobs table for the existing work: 52 queues and their 173 columns stay; only the idle cost goes.
- A typed, sliced codebase: the 421 files that call the database and the hand-written shapes stay; only generated types and three rules arrive.
- A light front end: with MUI and client views kept, the home ships about twice the from-scratch budget (480 against 220 kB [e]).
- One implementation of the case rule: the SQL and TypeScript twins stay, held by their test.
- A cheap first read: a cached read model still costs its full compute after each change, so a firm where ONE writes all day gains less than an idle one.
- A smaller catalog: triggers grow by about 110, tables and functions stay near today's counts.
- A recovery point under 24 hours, and a staging the size of production.

**Risks.** The VPS stays the single place of background work, filing and the WhatsApp Web gateway, and is shared with another product. A probe that is too strict loses work (bounded by its test and the two weeks of hourly unprobed runs). A missed mark is a stale screen (bounded by the catalog test and `fresh_until`). The cutover is the one moment the product is read-only. Vercel's usage pricing and the `after()` limits may differ from what is assumed.

**To measure before committing, in order of what they decide.**
1. After phase 1, a week of statistics with planning time on: the real means of the 24 hot functions on a healthy host in the same city. It decides whether phase 5 comes before or after phase 4, and whether the cache alone holds the budgets.
2. PostgREST's schema-cache load on Small, how long it keeps a pooled connection, and a connection's memory over a day.
3. The signing algorithm of an access token (for `getClaims`); whether LISTEN passes the session pooler from the VPS.
4. How often a firm's marks move per hour while ONE works (the cache's hit rate).
5. Bytes per case and per file from the pilot firm's import (the disk forecast of section 2).
6. Typecheck time with the program split; pgTAP time on 4 workers.
7. The route table after each front-end step (the estimates of section 7).
8. The restore drill's time; whether today's plan has any managed backup.
9. The prices: Supabase sizes and overage, Vercel Pro and its usage, the VPS, Actions minutes.
10. Whether the courts and the DJEN need a Brazilian address (it keeps the worker in Brazil in any topology [infra-topology open question]).

## 14. Guarantees kept

**What is well built stays as it is** [security-and-invariants-11]: default-deny privileges with their catalog test; the vault sealed in the backend with `VAULT_KEYS` and never in a dump; tokens stored as hashes with their limits in SQL; begin under the person and record by the backend around vendor calls; `search_path` on every definer function; file bytes with no storage policy; two firms in every database test. Nothing in this design touches them; the new objects follow them (`ops` is not exposed and has no grant to a session role; the marks and the cache are reached through definer functions that check the firm; every new pgTAP file runs with two firms).

**The owner's constraints.**
- *Firms isolated at the database:* RLS on every table and explicit grants stay; the policies change form, not meaning, proved by the two-firm suite. The cache is keyed by firm and scope inside the database, never on the web host.
- *Rules as tested pure code; AI never decides a rule:* `case_state` stores what the existing rule decided; no rule moves into a model or a cache.
- *Every vendor behind an adapter with a fake and a contract test:* untouched; the move of region changes configuration only.
- *Idempotent jobs:* claim-then-send and `for update skip locked` stay in every queue; what is due is still recomputed from the data at each ask (the probe is the queue's own predicate); a notice only wakes; `soon` still does what a person waits on; no event goes to a runner.
- *An audit event for every mutation:* unchanged in the 422 functions that write it in their transaction; fixed where it was weak (below).
- *Privacy as code:* AI outputs get a retention and a wider erasure; the dump excludes the vault and the test chats as today; no tracker is added; logs keep counts and times only.
- *No paid licence, pt-BR only, ONE never moves money, the two custodies:* untouched. `navegador` keeps its own container and gets its own key file, which narrows where a court login can be opened.
- *Autonomy per firm; general management first; a module versioned as data:* untouched, and reinforced: a module's sweeps run only for firms that have it.
- *Palette, logo, type:* untouched; the two visible changes (no white overlay, a tab's skeleton on first open) are shown to the owner first.
- *Features built ahead of use:* all kept; their idle cost goes to zero through the probes.

**Fixes for the real weaknesses.**
- *Operator not fenced by the second factor* [security-and-invariants-1]: `require_aal2()` (it exists, 0000_init) is called in the 36 operator write functions that lack it; the 12 policies `for all using (is_superadmin())` become `is_superadmin() and is_aal2()`; `requireSuperadmin()` checks the assurance level from the verified claims; resetting a person's factor requires the operator's own. `is_superadmin()` itself is left as it is (0000_init:221), so the gate that asks an operator to enrol keeps working. A generated pgTAP test sends an AAL1 operator token to each operator write function and expects a refusal.
- *The support-visit check is a cookie* [security-and-invariants-7]: the flag comes from `is_impersonated()` through `my_viewer()`, once per request, and on token pages from the verified support token; the cookie only draws the banner.
- *Audit events can be invented, and 38 are written after the fact* [security-and-invariants-8]: insert on `audit_events` is revoked from the session roles; the TypeScript call sites write through a backend-only function that takes the verified person's id and is awaited (whether the stamping trigger lets the backend write `person` is not verified; if not, it gains that branch); the operator console's sites move into their functions as each is touched.
- *Two helpers with no caller check* [security-and-invariants-10]: `file_is_receipt` loses its grant to session roles if only definer bodies call it, or gains the membership check; `validate_coupon` counts attempts per account in SQL and refuses above a limit.
- *pgTAP inside the database production uses* [migrations-and-tests-6]: the gate refuses `--test` and `--test-only` on a database marked production, and production's address lives only in the pipeline's secrets, in no `.env.local`.
- *Ledger with no checksum, no lock timeout, the deploy does not migrate* [migrations-and-tests-7]: a checksum per file verified at each run, `lock_timeout` on every DDL, migrations applied by the pipeline to staging and then production before the app is promoted.
- *One project for production, development and test* [infra-topology-2]: two projects and the embedded Postgres; development sessions never hold production's keys.
- *The backup inside what it backs up, without the logins* [infra-topology-3]: the managed backup plus a nightly dump with `auth` and a file sync, both outside the project and one outside the vendor, with a monthly restore drill.
- *A production deploy waits for no check* [infra-topology-10]: one pipeline in which the deploy needs CI, the CLI is pinned, the region is versioned, and the worker ships from the same commit only after the app.

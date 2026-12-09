# ONE · design from scratch

Stance: an empty repository today, the same product scope, the same decisions of the owner, and everything the verified audit taught. Then, apart, what of it is reachable from today's code.

Labels on every number: **[m]** measured (finding id or facts file), **[e]** estimated (method said), **[a]** assumed, to confirm. "Not verified" means I could not check it.

## 1. Thesis

1. ONE is not inflated in money (its bill today is close to zero [a]); it is inflated in work nobody asked for: 79.3% of 1.54 M database requests are robots, 28.2% are three idle loops, about half of the signed-in database time is polling, and every answer is recomputed on read [m infra-topology numbers, live-and-polling-6, db-hot-paths-4]. Residue is 1.1% of database time [m residue-1]: cleaning is worth doing, but it is not the relief.
2. From scratch: what ONE decides is stored when it changes (who holds a case, what waits for a person, a revision number per firm and per case), so a screen is one transaction of index reads and a timer never computes anything.
3. One queue and one worker on a direct connection replace 105 polling sweeps and three loops; what is due is still recomputed from the data, in one statement, not in 16,841 HTTP runs a day [m background-work numbers].
4. Cards rendered on the server that stream and fail alone; three root layouts; a client's link with a budget of 150 kB against 469 kB today [m measured-extra].
5. The database, request and worker parts are reachable from today's code by migration, in about 70 working days [e], in service throughout. A rebuild is justified only for the UI layer, and only together with the official identity.

## 2. Topology

| What | Where | Size at 5 firms | Notes |
|---|---|---|---|
| Postgres, Auth, Storage, Realtime (broadcast only) | Supabase, São Paulo | production on 2 GB compute [a]; a second project for development and staging on 1 GB [a] | Edge Functions, pg_cron, pg_net unused, as today [m infra-topology numbers] |
| Web (Next.js) | Vercel, functions in `gru1` | Pro plan, one seat [a] | Hobby is non-commercial by the repository's own doc [m infra-topology-8]; the public site is static at the CDN |
| Worker | the VPS in Campinas that exists (16 GB, 10.3 GB available [m measured-extra]) | one Node process with lanes, plus a separate process for the court browser; Chromium and LibreOffice started per job | today five always-on containers hold 712 MB in real use [m measured-extra] |
| WhatsApp Web gateway (OpenWA) | same VPS | only while a firm chose it; 1.04 GB today [m measured-extra] | priced into the tier that allows it |
| Copies outside the vendor | one S3-compatible bucket (not a Cloudflare service: platform rule) | one dump a night, a files sync | owner chooses the vendor |

Gone: Inngest, the Chatwoot stack with its own Postgres and Redis (725 MB in real use [m measured-extra]), the second files bucket in the same project, the app-side fallback sweeps.

Rejected: the app on a Node server beside the worker. It saves about US$20 a month [a] and costs the CDN, previews, zero-downtime deploys and one more thing to operate by one developer.

**Monthly cost, all [a] (list prices, to confirm before the owner decides), USD:**

| | 5 firms | 50 firms | 200 firms |
|---|---|---|---|
| Supabase plan + production compute | 25 + 15 − 10 credit = 30 | 25 + 60 (4 GB) or 110 (8 GB) − 10 = 75 to 125 | 25 + 210 (16 GB) − 10 + point-in-time recovery 100 = 325 |
| Development and staging project | 10 | 10 | 10 to 15 |
| Vercel Pro | 20 | 20 to 40 (usage not estimated) | 40 + usage (not estimated) |
| Worker machine | the shared VPS (its cost was not verified) | ONE's own 8 GB machine, 25 to 50 | two machines, 50 to 100 |
| Outside bucket | under 1 | under 5 | under 20 |
| **Total** | **about 61 + the VPS** | **about 135 to 220** | **about 450 to 600** |

Today's bill for the same parts is about 0 + the VPS [a: Supabase's free size, Vercel Hobby; the Supabase plan itself was not verified]. So this design raises the bill by about US$60 a month at 5 firms. What it removes is not dollars: it is a host in swap (10 TB read for a 147 MB database, a nine-hour stall [m host-facts]), three scheduler moves forced by free limits [m infra-topology-8], and the hours spent around them. AI, WhatsApp, e-mail and signature usage are apart and not estimated here.

**What changes at 50 firms.** Nothing structural. The database goes up one or two sizes, chosen from memory measured after the read side exists; the worker moves to ONE's own machine; lane concurrency and the AI allowance per tier become real numbers. Sockets: 50 firms × 5 people × 1 to 2 tabs = 250 to 500 [e, the audit's own mix, live-and-polling-5], shared between tabs of one browser.

**What changes at 200.** Append-only tables are partitioned by month (already declared so, see 3); a second worker machine with lanes split (sending and AI on one, browsers and rendering on the other); the court-browser lane runs several contexts (its claim is skip locked, so replicas are a setting [m infra-topology-12]); Realtime peak connections of 1,000 to 2,000 [e] pass the included quota (quota and overage not verified), and the one-row poll is the alternative. I do not expect a read replica, because reads are index lookups: to confirm by measurement at 50.

Sizing basis: the database is busy 1.69% of one core today and the shortage is memory, not CPU [m infra-topology-9].

## 3. Database

**Schemas (20).** Sixteen hold tables by domain: `core`, `cases`, `docs`, `lawsuits`, `filing`, `msg`, `work`, `mkt`, `fin`, `billing`, `site`, `ai`, `ref`, `ops`, `pax` (the passenger module: its tables and `pax.cases`, an extension row per case, so no core query names a module column [db-schema-9]), `analytics`. Four hold functions: `api` (what the web server calls as the signed-in person), `worker` (what the worker calls), `private` (helpers and trigger functions), `live` (the only schema PostgREST exposes: the marks and the bell). A module is a schema and a slice; a backup chooses schemas.

**Expected object counts [e], with the audit's reasoning:**

| Object | Today [m] | From scratch [e] | Why |
|---|---|---|---|
| Tables | 313 | about 265 | 313 − 56 merged or retired + 3 new [db-schema auditor], + about 5 of this design (`case_state`, `attention`, `case_marks`, `schedules`, `one_work_ledger`). Full product scope kept, the 132 empty tables' features included |
| Columns | 4,132 | about 3,400 | 173 queue columns and the merged families leave [db-schema-1, -14] |
| Indexes | 995 (50.2 MB) | about 750 (under 15 MB) | queue partials, duplicates and the 8 indexes of raw decisions leave [db-schema-11, -2] |
| Triggers | 472 | about 250: about 160 generated (110 mark, 46 `updated_at`), about 90 hand-written | the 231 fence triggers become one mechanism [db-schema-4]; wakes and usage events move to the writer [db-schema-8]; hand-written ones are invariants only (195 domain triggers today) |
| Policies | 323 | about 265, all in the form `org_id = (select private.firm())` | evaluated once per query [db-schema-6, security-5] |
| Functions | 2,057 | about 650: `api` 440 (about 110 reads, 320 commands), `worker` 115, `private` 80, `live` 6 to 10 | db-functions auditor's estimate |
| Functions a browser can reach | 732 | 6 to 10 | the browser calls 22 today [m security-3] |

**What is stored (written when it changes):**

- `cases.case_state` (case_id, org_id, holder, why, step, step_since, flags, next_change_at, rule_version, computed_rev): written by ONE's advance from the one TypeScript rule in `packages/rules`. Lists, the stock and the board are index reads. No rule twin in SQL [db-functions-2, db-hot-paths-7].
- `ops.attention` (org_id, kind, subject, case_id, for_role, for_user, module_key, since, due_at): one row per thing that waits for a person, inserted and deleted by the command that opens or settles it. The home's list and the header's badge read the same rows, so they cannot disagree [ux-data-flow-7].
- `ops.firm_marks(org_id, topic, rev)` and `ops.case_marks(case_id, org_id, topic, rev)`: about 8 firm topics and 6 case topics.
- `ops.one_work_ledger`, appended beside the audit event where ONE acts, with a monthly rollup [db-hot-paths-12].
- `core.firm_entitlements` (org_id, plan, limits, valid_until), rewritten at billing events [db-hot-paths-11].
- `analytics.decision_cubes` (court, unit, judge, airline, problem, month, counts, award histogram); the forecast and the radar read cubes, never raw rows at request time (`case_forecast` is 1,666 ms today [m db-schema-2]).
- `ai.spend_days`, a rollup in place of a 1:1 copy of every run [ai-layer-7].

**What is computed on read:** what is relative to now (late, soon: stored as instants, compared in the query), what depends on the viewer, search and free filters over `case_state`, one case's own cards (plain reads by `case_id`), rare reports from the ledger.

**Drift.** A nightly reconciler per firm recomputes the state of every case whose `computed_rev` is behind and checks `attention` against one predicate per kind; it fixes and counts what differs, and the operator sees the count. This is the rule "recomputed from the data" applied to the read side.

**Marks.** One generic row trigger per table a person sees, generated from a declaration table `ops.mark_sources(table, topic, case_column, columns)` and firing only on the declared columns, so a worker's claim never moves a mark [live-and-polling-7]. A mark is bumped once per transaction, scope and topic. A catalog test refuses a table with `org_id` that is neither declared nor exempted by name. I chose generated triggers over "the command bumps" because a forgotten bump is a silently stale screen, and the hand-kept list already missed nine tables once [m live-and-polling-12].

**Jobs.** `ops.jobs(id, kind, lane, org_id, key, payload, run_at, state, attempts, locked_until, last_error)`, unique `(kind, key)` while queued or running, one partial index on `(lane, run_at)`. `ops.schedules(kind, cadence, next_run, last_run, last_result)`. `ops.job_runs` kept 30 days. Four functions: `worker.claim(lanes, n)`, `finish`, `fail`, `tick`. The subject row stays the truth; the job row is the lease and the wake (section 6).

**Functions.** A command is one function: guard, write, audit event, job enqueue, one transaction, answer `{ok, code}`; no sentence for a person lives in SQL [db-functions-13]. Session-facing functions take no firm argument: the firm comes from the verified session (a person has one firm, enforced by the database), so naming another firm is not possible; worker and operator functions still receive the firm. This narrows the wording of engineering rule 5 ("RPCs that receive the firm") without weakening it: say so to the owner. A read is `language sql stable`, security invoker under RLS, returning a declared row type, one per card. Security definer only on entry points that need it (commands, token pages, the vault), each with `search_path` set; helpers used inside a query are plain SQL with no `SET`, so the planner folds them [db-functions-7]. Function bodies are one repeatable file each (section 9).

**Settings.** Configuration stays data (rule 4). `ref.settings` is read once per statement through one `private.knobs()` value, never one getter per number (52 getters, about 470 call sites today [m db-functions-11]). About eight typed settings tables per firm in place of 23 small ones and 36 columns [db-schema-12].

**Same-shape families become one table each:** `ops.outbound_notices` (11 "told" ledgers), `ops.entity_events` (5 timelines), `core.access_links` (5 token tables), one import batch and row pair, `cases.answers` [db-schema-7, -14]. Each keeps its feature's unique key, so the reserved-once, sent-once guarantee is the same.

**Support visits and the operator.** A support visit is derived on the server from the verified session id and runs in a READ ONLY transaction: Postgres refuses every write, with no trigger and no per-function line. The few writes a visit itself makes (ending it, its audit record) go through the backend role. The operator is a database role the server assumes only for a session at AAL2; no table is writable by a policy on a profile flag.

**Analytical data.** Raw court decisions live in `analytics`, are collected only for the courts where firms with the module litigate, stay out of the nightly dump (they are public and can be read again) and move to compressed files per court and month when they pass a size the owner accepts; screens read cubes [db-schema-2, background-work-10].

**Declared from day one because retrofitting is costly:** append-only leaves (`ops.audit_events`, `ai.runs`, `ops.job_runs`, `msg.notifications`) partitioned by month; `statement_timeout` 3 s for reads and 8 s for commands of the session role, its own for the worker; `lock_timeout` on every migration.

**Features built ahead of use** stay applied and cost nothing while unused: no schedule runs for a feature no firm has, no hot read touches their tables, and a connection caches only what it touches [db-schema-5]. I do not apply schemas on first use: DDL triggered by a firm's switch is a risk with no runtime gain once nothing polls.

## 4. Request path

**Who talks to the database.** The web server only, over a pooled SQL connection in the database's region (transaction mode), through one `db` module. Each request is one transaction: the server sets the role and the verified claims with `set_config(..., true)`, then reads. RLS and `auth.uid()` isolate as today, and a request that forgot the claims reads zero rows. The browser reaches Supabase for three things: sign-in, a signed upload, and its mark (`live`). Today every `.rpc()` and `.from()` is its own HTTPS request and its own transaction (1,198 and 769 call sites [m infra-topology numbers]).

**Session check.** The middleware verifies the access token's signature locally against the published keys (the project already publishes an ES256 key [m measured-extra]; whether today's tokens are signed with it is not verified), reads AAL from the same claims, refreshes only on expiry with a 2 s deadline, and never treats "auth did not answer" as a logout [request-fanout-5]. Membership is read with the page's first query, so a removed person loses access at the next request.

**Budget, held by a call-count test per loader against a fake `db`:**

| Request | Database round trips | Today [m request-fanout numbers] |
|---|---|---|
| Middleware | 0 (1 to the auth server on expiry only) | 1 network auth call per matched request, prefetches included |
| Full page | 1 transaction (viewer + the page's top) + at most 1 streamed part | home 36 to 40, case 107 to 127 |
| Soft navigation | 1 | middleware + context 5 + page + about 20 from the header |
| Action | 1 command + 1 re-read in the same response | write + root re-render, often twice [ux-data-flow-2] |
| Page by token | 1 (`api.link_view(token)`, the token resolved once) | 16 to 19, the token resolved 16 times |
| Header | 0 per navigation; the badge comes with the viewer; the list is read when its panel opens or the `attention` mark moves | 20 to 24 per navigation and per minute |

`api.my_viewer()` answers membership, firm, modules, profile, finance level, second factor owed, plan name and the attention count. Entitlements are not in the request context: a limit is read where it is enforced.

**Caching.** Reference tables (courts, court systems, modules, settings, airlines, piece kinds) in process for 10 to 60 minutes with a tag the operator's write clears [request-fanout-10]. Heavy cards (numbers, timeline, forecast) cached on the server by `[firm, card, rev]`, so they are recomputed only when their mark moved. Per-firm data is otherwise never cached. Router stale time 30 s, checked against the mark at mount [ux-data-flow-14]. A firm's signed logo address cached for its lifetime. The public site is static, revalidated by tag.

## 5. Liveness

- **How a screen learns.** The mark trigger does `pg_notify`; the worker, which already listens, relays `{topic, case_id, rev}` to one private Realtime channel per firm: ids and counters only, never client data. One socket per browser, shared between tabs. The truth is the mark row: on connect, on return to the tab and every 60 s the browser reads its rows in `live` (a primary-key read under RLS; plain reads cost 2 to 6 ms on today's host [m live-and-polling numbers]). If the owner prefers no socket, the same hook polls the row every 20 s: 250 tabs are about 12 requests a second of that read [e]. Pages by token poll one number, bounded in time; a visit is recorded apart from what a mark covers [ux-data-flow-8].
- **What a change re-reads.** The page, which now costs at most 3 round trips: a live island debounces `router.refresh()` to one per 2 s per topic it shows. Two surfaces never refresh the route: the chat thread fetches only messages after the last id, and "ONE is working here" is drawn from the pushed state itself [live-and-polling-13]. Time-driven changes (a wait becomes late) use `next_change_at` and one client timer.
- **When a read fails.** A card keeps its last drawing and says since when; a failed first read says so in the card, with a retry in place; the home never depends on one read [request-fanout-4]. Text being typed lives outside the data tree, per conversation, so no refresh can lose it [ux-data-flow-6]. On a client's page each section answers its own `ok`, and the head never says "all done" over a section that was not read [ux-data-flow-5].

## 6. Background work

- **One queue, one worker, no HTTP polling.** The worker holds a direct session connection, sleeps until `NOTIFY` or the next `run_at`, and claims with `for update skip locked`. A request enqueues in the command's transaction and answers; the worker starts in under a second [e]. Lanes with their own concurrency, as data: `send` (WhatsApp, e-mail), `ai-interactive` (per-firm cap), `ai-background`, `ai-batch`, `browser` (court filing, its own process and its own keys), `render` (Chromium and LibreOffice, started on the first job, stopped after ten idle minutes), `capture`, `maintenance`. Every call has a timeout. One firm's draft never delays another firm's message [background-work-4].
- **What is due is recomputed from the data (rule 6 kept).** Three kinds of work, by the audit's split of today's 105 sweeps [e background-work design]: about 60 are events (enqueued by the write; an hourly reconciler per kind, one set query, re-derives what is owed and enqueues what is missing, so the queue is never the truth); about 25 are due at an instant stored on the row (hearing start, deadline day, bill due): `worker.tick()` probes those partial indexes for all firms in one statement; about 20 are periodic rows in `ops.schedules` with `next_run`, so late means delayed, never dropped [background-work-7]. A module's kinds run only for firms that have the module (the owner's rule of 2026-12-05).
- **Claim-then-send, once.** `(kind, key)` makes a second enqueue a no-op; `locked_until` is the one stale rule; attempts and backoff are columns with their steps as data; a dead job is a row the operator sees. Vendor sends keep begin-under-the-person, record-by-the-backend and their outbox row.
- **Rule 6's other half changes its mechanism, not its intent.** "Work a person waits on is never done through the job runner" was written for a runner with minutes of latency. Here the person's work goes through the queue and starts within a second, and a four-minute draft no longer lives inside a web request [ai-layer-6]. The owner or the developer should agree to reword it.
- **No executor on the web host.** No `sweepWhileUsed`, no `after()` with work in it. The worker writes a beat every 30 s from its own health; two minutes without one and the screens say ONE is late; a restart policy and an outside ping watch it.
- **An idle day** is about 3,000 statements on one connection (1,440 ticks, about 200 schedule runs, about 1,000 instant probes [e background-work numbers]) and no PostgREST request, against about 70,000 requests today [e background-work numbers]. Memory when idle: one Node process (the clock holds 330 MB today [m measured-extra]); the art drawer, the converter and Gotenberg, which hold about 280 MB today [m measured-extra], are down when idle.

## 7. Front end

- **Rendering.** Three root layouts by route group: public site (static HTML, no theme, toast or menu provider, no catalog), links by token, logged area. Server components by default; client islands for forms, panels, the composer, editors, the live island. Each card streams under its own Suspense and error boundary; mutations are server actions; reads are never server actions (Next runs them one at a time with the person's writes [m ux-data-flow-3]).
- **Styling.** Tailwind and the design tokens over headless MIT primitives, wrapped once in about 35 project components; no runtime CSS-in-JS (the code writes 3 `sx` and 0 `styled` today [m frontend-weight-6]). The palette, logo and type stay exactly as they are (rule 9). Tables render on the server with sort, filter and page in the address; charts are server SVG; no component with a paid licence.
- **Strings.** Resolved on the server; the catalog is one file per domain merged at build; an island receives a namespace of tens of keys. No HTML document carries the catalog (about 250 kB gzip in every document today [m frontend-weight-2]). pt-BR only; the copy rules test stays.
- **Icons.** Phosphor imported by name where drawn, rendered on the server; a registry only for the about 42 names that are data.
- **Budgets, gzip, checked in CI against the build's route table** [frontend auditor's budget]: public page 115 kB (the framework's shared floor is 103 kB [m]); link by token 150 kB; logged shell 170 kB; an ordinary screen +30 to 60 kB; the case and the attendance +120 kB. Panels, dialogs and a tab's panel load on first show; a tab keeps its state once mounted.
- **While a page loads.** The first bytes hold the frame (menu, header, title) and one skeleton per card in the card's own shape; no white overlay, no mount gate [frontend-weight-1]. The list of what waits comes first; slow cards arrive after it.
- **When a part fails.** That card says it could not be read and offers to try again; the others stay. A badge that could not be read shows that it could not, never a smaller number.

## 8. AI layer

Kept as built: tasks and prompt versions as immutable data, the executor over a store interface, input hashed and never stored, masking, the provider circuit breaker, autonomy per firm, rules as code after the model [ai-layer summary].

- **Queue.** AI work is `ops.jobs` in three lanes set on the task as data: interactive (a person waits: run at once; short answers stream into the screen from the web request, with the structured part as a short trailing answer [ai-layer-5]), background (owed within minutes, in the worker), batch (nobody waits: collected into Message Batches, results joined by job id [ai-layer-8]).
- **Idempotency by content.** Key = hash(task, prompt version, input hash) inside the firm, indexed; a succeeded run with that key is the answer before any call, so a re-claim costs nothing (today the hash has no reader and about 22 of 33 keys carry the claim number [m ai-layer-2]). Reuse across firms of the reading of an identical public text is the owner's decision, off by default.
- **One call per piece of content.** `read-document` answers kind, check and fields; `read-publication` answers category, deadline or hearing and what it asks; a turn answers route, reply and funnel stage [ai-layer-4]. A small model first, escalating what it marks unsure; the tier per task set from a small eval set kept with the task [ai-layer-12]. Effort and cap are required fields of a version [ai-layer-11].
- **Requests built to cache.** System prompt and schema as a marked prefix, stable content before volatile, the court robot's exchange append-only; cache tokens recorded and priced in the ledger [ai-layer-3].
- **Bookkeeping.** Two round trips per run: the claim returns job, payload and prompt id (immutable versions cached in the worker); one finish records, prices, applies the answer and queues the next step in one transaction (4 to 6 trips and 3 rows today [m ai-layer-7]).
- **Budgets.** A monthly allowance per tier as data, checked in the claim: a warning at 80%; at the limit the background and batch lanes wait and the interactive lane hands the work to a person, said as such [ai-layer-9]. A token count before an oversized call. The numbers are the owner's.
- **Retention.** `ai.runs` by month keeps metadata, hash, tokens and cost; the output lives on the domain row, and on the run only while an approval waits or for 30 days, so erasure is one rule [ai-layer-10]. The console refuses to publish a version whose provider has no key in production [ai-layer-13].

## 9. Engineering

- **Code.** Vertical slices: `src/domains/<name>/` with `queries.ts` (every read), `commands.ts` (every write), `views/`, `work/` (job handlers). Lint allows the `db` module only in those two files, cross-domain imports only through `index.ts`, and the module only through its registry (ten core files import it today [m code-organization-9]). One `action(schema, handler)` wrapper (session, firm, support fence, validation, result, revalidation) and one `useAction` hook, in place of 625 hand scaffolds [m code-organization-4]. The worker is its own app with one entry; server kits live under `infra/`.
- **Types.** Generated from the embedded database CI already starts; reads return declared row types (jsonb only for real documents), so a renamed key is a compile error. One camelize at the boundary. Closed lists are declared once and generated into unions, guards and label keys [code-organization-7]. No ORM mirror.
- **Where a rule lives.** Once, pure and versioned, in `packages/rules`; the backend runs it and stores what it decided with the rule version; SQL keeps isolation, constraints, audit and claims, and checks only the shape of what was stored. AI never decides a rule.
- **Tests.** Pure rules on node (jsdom only for `*.test.tsx`). pgTAP by domain beside the schema, one shared fixture with two firms and `sign_in()`, in 4 workers on copies of a migrated template cached by the schema's hash. Catalog invariants generated: RLS and grants on every table, every table declared or exempt for marks, a two-firm isolation test over the catalog, every function with a caller. Five signed-in journeys on the real stack. Adapters keep their fakes and contract tests.
- **Migrations.** Tables, columns, indexes and data moves are numbered files with a checksum in the ledger and `lock_timeout`; functions, policies, grants and triggers are repeatable files applied when their hash changes, so a three-line change is a three-line diff git can merge (41% of all function text written so far was a rewrite, and one stale copy dropped a branch in production [m db-functions-8]). Budgets in `harness:check`: functions per schema, tables, triggers, bundle per route, round trips per loader.
- **CI and deploy.** One pipeline: verify, migrate staging and run the suite there, migrate production (expand), deploy app and worker from the same commit, contract in a later release. Target 8 minutes of CI [e migrations-and-tests design] against 22 min 35 s and 15 min 15 s today [m measured-extra]: typecheck by project references (13 min 41 s today [m]), lint without the type program, one migration from zero. Tool versions and the region in the repository.
- **Environments.** Production; a development and staging project; the embedded Postgres for tests. No test ever connects to production.
- **Backups and restore.** The vendor's daily backups as the first path [a: included in the paid plan]; a nightly `pg_dump` in custom format run on the VPS, with the auth schema, without the vault's secrets and without `analytics`, encrypted with a key the owner holds, one object a night outside the vendor; a nightly files sync where an erasure reaches the copy; a monthly restore into the embedded Postgres that fails loudly. A register of everything temporary (owner, ending condition, date, what leaves with it) read by `harness:check` [residue-14].

## 10. What leaves

**Safe now (no decision of the owner, no product change):**

- The Drizzle mirror, its configs, `db:schema:pull` and the "ORM: Drizzle" lines: 8,455 lines, 141 of 313 tables, no importer [db-schema-13, code-organization-6, residue-9, migrations-and-tests-12].
- 686 of 884 icon files, the alias and the stubs; the registry cut to the about 42 names that are data [residue-6, frontend-weight-3, -13].
- Six dependencies with no live import and the CSS of four of them; about 1,190 lines of override CSS for components never rendered [frontend-weight-10, -9, residue-11]. `IDataset` moves before `components/charts` goes.
- 19 unreachable source files that are not marketing archetypes; two tracked files of `.next-verify`; the `.vercelignore` entry; `STRIPE_*` and `INNGEST_EVENT_KEY` in `.env.example`; the previous product's documents once the ten code references to `BILLING.md` and the marketing hook's pointer are fixed [residue-12, -13, infra-topology-13].
- `notice_optins`; 2 duplicate indexes and the plain indexes that are a prefix of a unique one; about 20 functions with no caller, keeping the four operator write paths (`publish_consent_term`, `admin_save_psc_provider`, `admin_set_airline`, `admin_set_court_system_files`) and `rls_auto_enable`, with the pgTAP lines that call them [db-schema-10, -11, db-functions-14, residue-4].
- ESLint's type program (no typed rule is on), the second migration from zero in CI, jsdom for pure tests, 52 private database clusters on the developer's disk (9.7 GB) [migrations-and-tests-3, -9, -10, -11].
- The test run against the project production uses (`--test`, `--test-only`): the gate refuses that project; `db:migrate:remote` stays [migrations-and-tests-6].
- The kit's bot and app templates in `packages/atendimento`; the deploy files move to `infra/` [code-organization-13].
- The mount gate and the white overlay, after one visual check that the shell does not flash [frontend-weight-1, ux-data-flow-10].
- Repeated reads inside one view (`firm_team` x5, `firm_hearings` x4) and the per-request await of `org_entitlements` [request-fanout-3, -7].

**Decisions of the owner:**

- Delete the app at Inngest: then the package, the route, the deploy step, the key and 30 test mocks go [background-work-11, residue-10, infra-topology-7].
- Chatwoot's last day per firm (earliest 2027-01-02): then about 12,200 lines and 725 MB on the server go, after `chatwoot_rooms` is renamed; OpenWA stays [residue-5, infra-topology-6].
- The old test chat: gone, or reused by the attendant's test phone of M7 [residue-8].
- The inherited commercial stack (one-time grants, add-ons, the currency layer, attribution, blog, announcements, newsletter): defer until a sale needs it, or keep [residue-2, -7].
- The 12 marketing archetypes with no importer: the kit for the official site, or delete [residue-12].
- The second files bucket replaced by a sync outside the vendor; raw court decisions out of the nightly copy [background-work-12, -10].
- Whether the firm finance book, the agency area and ONE's CMS wait for a first firm (the audit's "near 200 tables"): a product call; this design does not need it.
- `packages/presence` (5,386 lines for one site): its scope [code-organization open question].
- OpenAI and OpenRouter providers, once the live prompt versions are checked [ai-layer-14].

## 11. Path from today

Eight phases, about 69 working days [e: the developer with parallel sessions; verification, not authoring, sets each figure]. The product stays in service; nothing is dropped before its replacement has run for two weeks.

**P0 · Guard rails and relief, no redesign (7 days).**
Goal: close the open risks and stop the avoidable load while the owner provides the host.
Items: the deploy waits for both CI jobs; the gate refuses tests on production's project; `lock_timeout` and a checksum in the ledger; CI cut (lint without types, one migration, pgTAP in 4 shards on a template). `is_superadmin()` requires AAL2 (it is defined once, in `0000_init.sql`, so one redefinition closes the 36 functions and the 12 policies); the support flag derived on the server; the 37 separate audit writes moved into functions, then the insert grant revoked; the two helpers fenced. VPS loops back off to 60 s when idle; the header reads nothing on navigation and has an in-flight guard; local session verification with a deadline; beat mark at the start and a `last_run` per daily sweep; the backup off the beat, skipping empty tables; `sweepWhileUsed` off; the client's page says when a section could not be read; the safe removals.
Risk: low, items are independent. The deploy gate adds CI's time to each deploy until the typecheck is split.
Rollback: revert the item's commit; the AAL2 change is one function.
People notice: fewer bounces to sign-in and fewer 504s; an operator passes the second factor before any operator act.
Owner: delete the app at Inngest.
Exit: robots' requests under 35,000 a day [e: about 70,000 today, the loops' 47,000 falling to about 6,000]; no network auth call in the middleware for a valid token; a failed CI blocks its deploy; CI under 15 minutes.

**P1 · The database's new home (6 days, after the owner's yes).**
Goal: production alone on a right-sized project in São Paulo; schema and code deployed by one hand; a copy outside.
Items: a baseline squashed from the 378 files, proven equal by a catalog comparison in CI, with functions split into repeatable files; both projects created from it; the move rehearsed on the development project; one night window: writes stopped, dump and restore of the product's data, the logins and the 57 files (147 MB [m]), addresses switched on Vercel and the VPS; the pipeline applies migrations; the nightly dump outside; the first restore drill.
Risk: medium. Moving the auth schema between projects is not verified: the rehearsal settles it. The hosted catalog may differ from the files (a half-written 0120 was once applied): compare first.
Rollback: the old project stays untouched for 14 days; going back is two addresses. The go or no-go check happens before writes reopen.
People notice: one announced window of under an hour [e]; everybody signs in once; every page answers faster (each round trip was 120 to 220 ms [m host-facts]).
Owner: the paid Supabase plan and the two projects, Vercel Pro, the outside bucket's vendor.
Exit: 0 MB of swap and 0 pool timeouts over 7 days; a restore drill passed; a migration reached production only through the pipeline.

**P2 · One queue, one worker (10 days).**
Goal: no robot polls over HTTP.
Items: `ops.jobs`, `ops.schedules`, the worker app on a direct connection; the three loops first; then the sweeps family by family (the handler calls today's claim function, so the claim columns stay until P7); reconcilers; lanes and per-lane keys; `soon()` call sites enqueue; the clock and the fallback rounds leave.
Risk: medium to high, these paths send messages. Each family moves behind a setting, and the 38 round-trip journeys run on both sides.
Rollback: the family's setting back to its old sweep.
People notice: leftovers move in seconds, not at the next five-minute beat; the operator gets a list of jobs with their failures.
Owner: agree the new wording of rule 6.
Exit: robots' PostgREST requests under 500 a day; an idle day under 5,000 statements; no scheduled run missing in 14 days of `job_runs`; no double send.

**P3 · The read side (12 days).**
Goal: nothing on a timer computes a reading.
Items: marks with generated triggers and the catalog test; pulses read marks, the hash kept two weeks as a shadow that reports misses; `attention` filled first by a worker job that runs today's ten attention functions once when the firm's mark moves, then command by command; `case_state` written by the advance from `caseNow`, `case_standing` demoted to the nightly reconciler; the one-work ledger with a backfill; the entitlements row; cubes for the case forecast; the relay to the firm's channel.
Risk: medium: a table not declared is a stale screen (the test and the shadow catch it); drift (the reconciler).
Rollback: a setting sends the pulses back to the hash and the lists back to `case_standing`.
People notice: the badge and the home agree; changes show in a second or two; an open tab no longer slows the others.
Owner: socket or poll.
Exit: an idle home tab at most 2 requests and 20 ms of database time a minute; the ten attention functions under 5% of signed-in database time (43% today [m]); drift 0 for 7 days.

**P4 · Request path and cards (12 days).**
Goal: a page is 1 to 3 round trips and a card fails alone.
Items: generated types; the `db` module (PostgREST first, same shape; the direct connection for the web server is a later switch inside it); `my_viewer`; the home's top and its streamed parts; the case's top and one read per tab; `link_view`; the header from the viewer; the reference cache; the action wrapper; a boundary per card; router stale time; call-count tests; keyset pages for the books.
Risk: medium to high on the case screen (73 files): one screen at a time.
Rollback: per screen; the old loader stays a week.
People notice: content arrives card by card; a failed card says so alone; a save redraws sooner.
Owner: a canvas of how a screen loads and fails, before it is built (a cross-screen visual change); whether a tab's panel may load on first show (canvas of 2026-11-25) and whether the action lock is the card's or the case's (canvas of 2026-11-10).
Exit: call counts: home 3, case 3, page by token 1, header 0 per navigation; server time p95 under 300 ms for the home and 500 ms for the case [a: targets on the new host].

**P5 · What ships to the browser (8 days).**
Goal: the client's link and the site stop paying for the app.
Items: a bundle analysis first; three root layouts; the site static; the catalog split, strings on the server for the site and the pages by token; the icon registry; panels and wizards loaded on first show; the pages by token on Tailwind and tokens alone, same look; budgets in CI.
Risk: low to medium, visual regressions; screenshots of each route before and after.
Rollback: per route.
People notice: a client's link opens faster on a phone.
Owner: nothing while the look does not change.
Exit, from the route table: `/c/[token]` at most 150 kB, the public home 130 kB, `/inicio` 400 kB, `/casos/[id]` 480 kB [e: targets to fix after the analysis]; no catalog in a public or token document.

**P6 · The AI layer (6 days).**
Goal: no paid duplicate, cached prefixes, a ceiling per firm.
Items: the content key; the cacheable request and its price in the ledger; effort and cap required; outputs moved to the domain row with the 30-day rule; the allowance per tier; merged readings as new prompt versions, published through a module version, in shadow against an eval set first; the batch lane last.
Risk: medium: a merged prompt changes answers.
Rollback: the previous version (versions are immutable).
People notice: ONE answers a WhatsApp message sooner; a long draft is followed without a spinner.
Owner: the allowance per tier; reuse of public texts across firms; which tasks may wait an hour.
Exit: at most 2 bookkeeping round trips per run; cache-read tokens recorded on the conversation and the robot; 0 paid duplicates in a re-claim test.

**P7 · Contract (8 days).**
Goal: remove what the new paths replaced.
Items: queue columns and claim families dropped; one support fence in place of 231 triggers, after the 22 functions that rely on the trigger alone get their own check [security-6]; policies to the once-per-query form; helpers out of the exposed schema; pgTAP re-filed by domain with the shared fixture; Chatwoot's code and server on the owner's date; the owner's removal decisions.
Risk: medium, drops cannot be undone: each after two weeks unused and a dump.
Rollback: the dump; functions are files.
People notice: nothing.
Owner: the decisions of section 10.
Exit: 4 claim functions; under 260 triggers; CI under 10 minutes [e].

**Only worth doing in a rebuild:** moving the 313 tables into domain schemas (every function body names them); dropping the firm argument from 322 signatures; merging the same-shape families and the settings tables (maintenance gain, a data move each); replacing MUI under 288 client files; the three function schemas in full (about 650 functions instead of 2,057).

**Is a rebuild ever justified?** Not of the whole product. Estimate: 30 days of authoring (60% of the 50 working days the first build took, the design being known) + 27 of verification (107 pages at a quarter of a day) + 5 of data rehearsal = about 60 days [e] with no new feature, two code bases and the pilot waiting, against 69 days in slices that each improve the product in service. The database converges by expand and contract and never needs a restart. The one rebuild I would schedule is the UI layer, screen by screen, when the owner commissions the official identity: every screen is then touched and walked anyway, and that is when headless primitives replace MUI. A second trigger: after P5, a logged shell still above 300 kB or a measured hydration problem on a mid-range phone.

## 12. Results expected

"After" is the end of the path (P7); the from-scratch target is given where it differs.

| Metric | Today | After | Basis |
|---|---|---|---|
| Database requests, one home view | 36 to 40 on the server, about 67 with the header poll and the browser's own [m request-fanout numbers] | 3 [e] | the call-count budget of P4 |
| Database seconds, one home view | about 18.4 s of summed means plus 4.3 s for the header, on the host in swap; 0.1 to 1 s per read when run alone [m db-hot-paths-3, host-facts] | 0.03 to 0.1 s [e] | 3 to 6 index reads at the 2 to 20 ms plain reads cost on today's host [m db-hot-paths numbers]; heavy cards cached by revision |
| Database requests, one case view | 107 to 127 [m request-fanout-2] | 3 [e] | budget of P4 |
| Database seconds, one case view | not measured whole; 16 of its calls sum 5.6 s [m request-fanout numbers] | 0.05 to 0.15 s [e] | plain reads by `case_id` |
| Idle home tab, per minute | 20 to 22 requests, 5.6 s of database time [e by measured means, live-and-polling numbers] | 0 requests with the socket; 1 mark read of 2 to 6 ms on the fallback [e] | marks |
| Idle day of background work | about 70,000 requests [e background-work numbers], about 600 s of database time [e: 29,219 s of polls and loops over 48 days] | about 3,000 statements, 0 PostgREST requests, under 15 s [e: 2 to 5 ms a statement] | one worker, one connection |
| Memory per pooled connection | 1.5 MB fresh, 18 MB after the home's reads [m host-facts] | 2 to 4 MB [e, to measure] | narrow reads keep few plans [db-hot-paths-6] |
| First-load JS, home | 772 kB [m measured-extra] | 400 kB [e target]; from scratch 220 kB | lazy panels and wizards; from scratch no MUI |
| First-load JS, case | 758 kB [m] | 480 kB [e target]; from scratch 290 kB | tabs' panels on first show |
| First-load JS, client's link | 469 kB [m], plus about 250 kB of catalog in the document [m file size, not on the wire] | 150 kB, no catalog [e target] | its own root, Tailwind only |
| CI time | verify 22 min 35 s, database 15 min 15 s, side by side [m measured-extra] | under 10 min [e]; from scratch 8 | typecheck by references, shards |
| Monthly infrastructure bill | about US$0 + the VPS [a] | about US$61 + the VPS [a] | section 2 |
| Always-on containers of ONE on the VPS | 10 [m measured-extra list] | 3 (worker, court browser, OpenWA) | sidecars per job, Chatwoot gone |
| Triggers | 472 [m] | under 260 [e]; from scratch about 250 | fence as one mechanism |
| Functions a browser can reach | 732 [m] | about the same until the web server uses the direct connection; from scratch 6 to 10 | honest limit of the path |

## 13. What this design gives up, its risks, what to measure first

**Gives up.**
- Answers that are right by construction because they are recomputed at each read. Stored state can drift: marks bound a stale screen to the fallback read, the reconciler bounds a wrong state to a night.
- The web host as a second executor. If the worker's machine is down, work waits in the queue and the screens say ONE is late. At 5 firms that machine is a single point for background work.
- A database a browser can call. A future mobile app or a third party goes through server routes.
- PostgREST's pool for the server: the `db` module owns its pool discipline.
- About US$60 a month.
- From scratch only: MUI's ready components (the operator console's grid becomes server tables).
- The wording of rules 5 and 6, each to be agreed.
- One hot table for all work (`ops.jobs`): it needs its own vacuum settings.

**Risks.** `LISTEN` through the session pooler or direct IPv6 from the VPS is not verified (fallback: a 2 s one-statement poll on the open connection, no HTTP). Realtime's quota and memory on the chosen plan are not verified (fallback: the poll). A bulk import bumps a firm's mark once per transaction, but a hot mark row under many small transactions is untested. `case_state` lags a write by the worker's start: a person's own action runs the advance in its own request, and the rest follows within a second [e]. The move of the auth schema between projects is unrehearsed.

**Measure before committing.**
1. The `alg` of one access token (decides local verification as designed).
2. Planning against execution inside `case_standing` and `firm_today` (one day of `track_planning`, `EXPLAIN (ANALYZE, BUFFERS)`) on the new host: the audit infers that the cost is the functions' width, it did not measure it [db-hot-paths-4]. If the healthy host makes them 10 times cheaper, P3 keeps its marks and attention and may postpone `case_state`.
3. Memory per connection after the new reads, and how long the pool keeps a connection.
4. A bundle analysis. The lightest logged routes measure 260 to 281 kB [m route table], so the shared shell is at most about 240 kB [e] and the rest of the home's 772 kB comes from what the page imports: which chunks is not known.
5. `LISTEN` from the VPS; Realtime's limits.
6. How often a firm's and a case's mark move per hour (never measured [live-and-polling open question]).
7. Bytes per case from the pilot firm, to size 50 firms.
8. Why the typecheck needs a 6 GB heap (`tsc --extendedDiagnostics`).
9. The hosted catalog against the 378 files, before the squash.
10. Vercel's function time limit, GitHub Actions minutes a month, and whether courts and the DJEN accept only Brazilian addresses (it fixes where the worker lives).

## 14. Guarantees kept

**Carried over unchanged** [security-and-invariants-11]: default-deny grants with their catalog test; the vault (AES-256-GCM in the backend, `VAULT_KEYS` never in the database, refusal of names that would hold a lawyer's credential, never in a backup); tokens stored as hashes with their limits in SQL; begin under the person, record by the backend around every vendor call; `search_path` on every definer function; file bytes with no storage policy; two firms in every database test, plus one generated isolation test over the catalog.

**The owner's constraints.**
- Firms isolated at the database: RLS on every table in the once-per-query form, the firm derived from the session, explicit grants in every schema file.
- Rules are tested pure code: `packages/rules` is the only implementation; SQL stores the decision and the rule version. AI never decides one.
- Every vendor behind an adapter with a fake and a contract test: untouched.
- Jobs idempotent: one claim with skip locked, one stale rule, what is due recomputed from the data by `tick` and the reconcilers.
- An audit event for every mutation, written by the command before commit.
- Privacy as code: consent per purpose, retention and erasure as jobs, AI outputs under one retention rule, no personal data in a pushed message, no tracker in the logged area or on a client's link.
- No paid licence: MIT primitives only; the lint rule stays. pt-BR only. The firm's brand on what a client sees.
- ONE never moves money: the lint rule that keeps the firm's books out of ONE's billing stays.
- The two custodies: sealed in the vault, opened only for a declared use; the court-browser lane is the only process that holds the keys to open a court login, and the render and convert processes hold none [infra-topology-5].
- Autonomy per firm (`autonomy_decisions`), what ONE did said as ONE's work: `attention` holds only what a person does or decides; ONE's work is the ledger.
- General management first: the module is a schema and a slice behind a registry; `cases.module` has no default; `attention` and the cubes carry `module_key`, and a module's schedules run only for firms that have it.
- A module versioned as data: prompt changes of P6 reach cases only through a published module version.
- Palette, logo and type untouched; a cross-screen visual change goes to a canvas first (P4).

**Fixes for the real weaknesses.**
- security-and-invariants-1 (operator not fenced by the second factor): P0, `is_superadmin()` answers true only at AAL2; from scratch, an operator role assumed only at AAL2 and no table writable by a profile flag.
- security-and-invariants-7 (a cookie decides the support visit): P0, the flag is derived on the server from the verified session against the support sessions; from scratch the transaction is READ ONLY.
- security-and-invariants-8 (audit events a member can invent, 37 written after the fact): P0, the 37 sites move into functions, then no session role may insert into the audit table.
- security-and-invariants-10 (two helpers with no caller check): P0, `file_is_receipt` loses its grant or checks the firm; `validate_coupon` is limited at the server.
- migrations-and-tests-6 (pgTAP inside production's database): P0, the gate refuses that project; P1, production has its own.
- migrations-and-tests-7 (no checksum, no lock timeout, deploy applies nothing): P0 checksum and `lock_timeout`; P1 the pipeline applies migrations before the app is promoted.
- infra-topology-2 (one project for everything): P1, two projects.
- infra-topology-3 (the backup inside what it backs up, without the logins): P1, a nightly dump with the auth schema outside the vendor, a files sync, a monthly restore drill.
- infra-topology-10 (a deploy waits for no check): P0, the deploy needs both CI jobs; tool versions and the region in the repository.

# Everything that runs and costs (dimension `infra-topology`)

Read-only review of `C:/AppsProjects/one` as it is on disk on 2026-12-08. Numbers come from `host-facts.md`, `db-facts.md`, `db/rpc_calls.json` (PostgREST statistics, 2026-10-21 to 2026-12-08, 48.04 days) and from the files named. Nothing was run and no service was contacted. Every price is an assumption to confirm. What actually runs on the VPS (as opposed to what the compose files ask for) was not verified.

## 1. The topology today

```
Browser (Brazil)
 ├─ pages, actions ─▶ Vercel (Hobby) ── edge middleware ─▶ Supabase Auth (us-east-1)      1 RT per request
 │                     └ Node function gru1 ─▶ PostgREST (us-east-1) ─▶ Postgres 17 (Nano, 426 MB)
 │                                              36 to 127 HTTPS requests per page view, pool of 10
 │                     └ after(): AI work ─▶ Anthropic (US) ─▶ PostgREST
 ├─ pulses (useLiveRead) ─▶ PostgREST (us-east-1) directly, every 1.5 to 20 s
 └─ uploads/downloads ─▶ Supabase Storage (signed URLs, bytes never through the app)

Shared VPS in Brazil (187.53.106.93, also Orkestree's)
 ├─ one-relogio: relogio (5-min beat), navegador (Chromium), conversor + conversor-office (Gotenberg/LibreOffice), artes (Chromium)
 │    each ─▶ PostgREST (us-east-1) with the service role; relogio also ─▶ DJEN, courts, Meta, Resend, Anthropic
 ├─ atendimento-one: chatwoot-rails, chatwoot-sidekiq, postgres 16 (pgvector), redis, openwa
 └─ borda: Caddy (TLS for both products; the firms' sites, proposed)

Webhooks: Meta, OpenWA, Chatwoot, Asaas, D4Sign, ZapSign ─▶ Vercel gru1 ─▶ PostgREST (us-east-1)
GitHub Actions: CI (2 jobs) ∥ deploy (Vercel cloud build ─▶ Inngest sync ─▶ bundle + ssh the clock to the VPS)
```

**One user request** (`/inicio`, a manager): browser → Vercel edge middleware, which calls `auth.getUser()` in Virginia (`packages/auth/src/middleware.ts:55-57`) → Node function in `gru1` → 36 to 40 HTTPS requests to PostgREST in 6 to 7 sequential hops (the request-fanout auditor's count; `/casos/[id]` is 107 to 127 in 13 to 15 hops). At 120 to 220 ms per round trip (`host-facts.md`) the network floor is about 0.9 s for the home and 2 s for a case before the database does anything. Each PostgREST request takes one of 10 pooled connections. After the page, the browser polls `firm_pulse` (20 s) or `case_pulse` (1.5 to 2 s) straight to Virginia.

**One clock beat** (`apps/web/clock/main.ts:18-20`, every 5 min, budget 200 s): the Node process on the VPS runs each due sweep one after the other (`lib/jobs/sweeps.ts`, a `for` loop), each sweep at least one HTTPS request Brazil → Virginia. The background-work auditor counts 105 sweeps and about 66 requests per idle beat: about 10 s of pure transatlantic network per beat when nothing is due. Beside it three loops never stop: `conversor` every 5 s (`clock/conversor.ts:16`), `artes` every 5 s (`clock/artes.ts:27`), `navegador` two calls every 10 s (`lib/court-browser/worker.ts:49`).

**How often, measured.** 1,542,967 PostgREST requests in 48 days (32,115 a day): 1,223,297 by the service role (79.3%), 313,044 by signed-in users, 6,624 anonymous. The three loops alone (`claim_letterhead_paper` 195,186, `claim_court_login_check` 118,335, `claim_filing_batch` 118,330, `claim_content_art` 2,713) are 434,564 requests: **28.2% of everything the database ever received**. Total execution time is 70,268 s, a duty cycle of **1.69% of one core**: the database is not short of CPU, it is short of memory, and most of what it does is answer "nothing" to a robot.

## 2. What exists, service by service

| Service | Where | Asks for (compose limit) | Work it has done | Verdict |
|---|---|---|---|---|
| Next.js app | Vercel Hobby, `gru1` | plan limits | all screens, webhooks, `after()` work | keep the app; the plan is wrong (section 5) |
| Supabase: Postgres + PostgREST + Auth + Storage | us-east-1, Nano, 426 MB | free size | 146.8 MB database, 5 firms | wrong size and region (established); also prod = dev |
| Supabase Realtime, Edge Functions, pg_cron, pg_net, `supabase_vault`, `uuid-ossp` | same host | share its memory | no use in the code (0 `.channel(`, 0 `functions.invoke`, no `supabase/functions`, 0 references in migrations) | idle; turn off what the dashboard allows |
| `relogio` (clock) | VPS | 768 MB, 1.0 CPU (`clock/compose.yml:35-36`) | all 105 sweeps | keep one worker, change how it finds work |
| `navegador` (ONE's browser) | VPS | 2 GB + 1 GB shm, 1.5 CPU (`:63-68`) | 6 filing batches, 0 rows in `court_login_uses`; 236,665 polls | keep (owner's way 1); start Chromium per job |
| `conversor-office` (Gotenberg + LibreOffice) | VPS | 1 GB, 1.0 CPU (`:88-89`) | `firm_brands` has 1 row | always on for a handful of conversions ever: on demand |
| `conversor` | VPS | 384 MB, 0.5 CPU (`:120-121`) | 195,186 polls | fold into the one worker |
| `artes` (second Chromium) | VPS | 1 GB + 1 GB shm, 0.5 CPU (`:149-154`) | 6 arts; 2,713 polls | fold into the one worker, on demand |
| Chatwoot: rails, sidekiq, Postgres 16, Redis | VPS | 1.2 GB + 1.0 GB + 768 MB + 256 MB, 3.5 CPU (`modelos/implantacao/compose.compartilhado.yml:17-35`) | 1 `chatwoot_accounts` row, 11 conversations, 129 messages | a second database and a Rails app for one firm's panel; retire as planned |
| OpenWA | VPS | 3 GB, 1.5 CPU (`:48-49`; profile on in `implantacao/pilha-one.sh:73`) | 4 `wa_numbers` (how many through OpenWA: not verified) | keep only while a firm uses it; sized per number |
| Edge Caddy | VPS | 256 MB (`borda/compose.yml:16`) | TLS for both products | keep |
| Inngest | SaaS | free | **no function since 2026-11-14** (`app/api/inngest/route.ts:9-12`, `functions: []`) | delete |
| Resend, Asaas, Anthropic, Meta | SaaS | usage | as designed, behind adapters | keep |

Sum of ONE's limits on the VPS: clock stack 5.1 GB and 4.5 CPU, Chatwoot and OpenWA 6.15 GB and 5.0 CPU: **about 11.3 GB and 9.5 CPUs of limits for 5 firms**, on a 16 GB machine the kit's own comment budgets at 14 GB for two products (`compose.compartilhado.yml:9-11`). Limits are ceilings, not use; real use was not verified.

## 3. Findings

### F1. Every query is its own HTTPS request, and the code has no other way (design)
`createDb` (`packages/db/src/index.ts:22`, Drizzle over postgres.js) has **zero callers**; `@flyee/db` is named only in `next.config.mjs:37` and `apps/web/package.json:35`. The 8,455 lines of schema mirror are never used at run time. Every one of the 1,198 `.rpc(` and 769 `.from(` call sites (`code-facts.md`) goes through supabase-js to PostgREST. Consequences that recur at any host size: a page costs hops × round trip; nothing can be sent as one batch or one transaction; each request pays PostgREST's role switch and claims; nothing can `LISTEN`, so every worker polls. The only direct SQL connection in the product is the nightly backup (`packages/backup/src/index.ts:45`). In-region the latency cost shrinks about 50 times; the request count, the pool contention and the polling stay.

### F2. Production, development and test share one database (design, risk)
`host-facts.md`: one project for both. 376 migrations were applied to it in 48 days (7.8 DDL files a day on the database production serves); every one makes PostgREST reload a schema cache of 2,057 functions (last load 77.8 s). Parallel sessions rehearse against it; a half-written migration reached it once and a dry run stalled the clock (session notes of 2026-11-09 and 2026-11-25). The pipeline never applies migrations (`docs/DEPLOY.md`, "O que o deploy NÃO faz"), so schema and code reach production by two unrelated hands.

### F3. The backup lives inside what it backs up, and misses the logins (design, risk)
`runBackup` writes to the bucket `backups` of the same project (`packages/backup/src/index.ts:7,46`) and reads only `table_schema = 'public'` (`:55-58`): `auth.users`, identities and second factors are not in it, nor any stored file. The files' "copy" is a second bucket of the same project (`packages/db/migrations/0205_file_copies.sql:14-16`; 57 objects, 16.7 MB twice). If the project is lost, both go with it. The package's README says the real layer is Supabase's native backup; whether this project has one depends on the plan (Nano is the free size, and the free plan has none: to confirm). It is also the heaviest nightly event: one upload per table, empty ones included (`:63-73`, `:148-150`): about 311 uploads a night (313 tables, 3 never copied, one table in two parts), 132 of them empty archives, 7,045 objects kept, and a full read of `market_decisions` (58.9 MB, re-collectable public data). The run of 2026-12-08 took 254 s and preceded the nine-hour stall.

### F4. Three always-on loops and five containers for work that happens a few times a week (design)
Section 1's numbers: 434,564 polls for at most 1 letterhead, 6 batches and 6 arts. A LibreOffice server and two Chromium images hold up to 4 GB of limits waiting. Each service also receives the whole secrets file (`clock/compose.yml:22-23,54-55,106-107,140-141`): the converter and the art drawer hold `VAULT_KEYS` and every vendor key though they need only the database's (one line for the security auditor).

### F5. A second stack, with its own Postgres, for one firm's panel (waste, already scheduled)
Chatwoot (Rails, Sidekiq, Postgres 16 with pgvector, Redis): 3.2 GB of limits. In the repository: `packages/atendimento` 8,444 lines in 85 files with **no importer** (the kit's robot, `base/bot`, 2,566 lines, is never started: `implantacao/compose.one.yml:8-9`; its templates, `modelos/`, 2,605 lines), `packages/chatwoot` 1,821 lines, `lib/chatwoot` 1,955 lines, four migrations, a webhook route and two sweeps. The owner already decided its end (`0375_panel_retirement.sql`; `platform_settings.whatsapp.old_panel`: live 2026-12-05, 28 days side by side, so from about 2027-01-02).

### F6. Inngest is still wired in though it holds nothing (waste)
`packages/jobs` (the `inngest` dependency), the route `/api/inngest`, its public prefix in `middleware.ts:36`, `INNGEST_SIGNING_KEY` on Vercel and a deploy step with five retries (`.github/workflows/deploy.yml:128-143`). 30 test files still mock `@flyee/jobs` with a `sendEvent` that no longer exists. One last sync, then delete.

### F7. The free plans shaped the design three times (design history)
`packages/jobs/README.md:9`: Inngest's free quota ended on day 4 (15 thousand executions a day). `docs/DEPLOY.md:292`: the beats were most of the CPU the Hobby plan allows, so the clock moved to a VPS and the deploy now has two targets, two secret stores kept equal by hand (`docs/DEPLOY.md:306-307`) and a script installed by hand (`clock/receber.sh:7`). Hobby builds only the owner's commits (`docs/DEPLOY.md:45`), so every commit is authored as one account. `next.config.mjs:16-31`: the 8 GB build container ran out of memory, so the build uses one CPU and skips type and lint checks. And `docs/DEPLOY.md:48` says it plainly: Hobby is for non-commercial use, the team moves to Pro before ONE serves a firm. Each move kept the polling volume and added a moving part.

### F8. A production deploy waits for nothing (risk)
`ci.yml:4-6`: CI runs beside the deploy, which does not wait. With `typescript.ignoreBuildErrors` (`next.config.mjs:31`), a push that fails types or tests is live in minutes, and the same push replaces all five worker containers (`receber.sh:70`, `--force-recreate`) even for a change of one screen. `vercel@latest` is installed unpinned (`deploy.yml:115`); the function region is a dashboard setting, not in `apps/web/vercel.json`.

### F9. What makes the platform need more than the data (answer to question 3)
- **Catalog size per connection.** 2,057 functions, 313 tables, 995 indexes, 472 triggers. A warmed connection holds 18 MB (`host-facts.md`); PostgREST's 10 are 180 MB, beside 224 MB of `shared_buffers` (`db/settings.json`: 28,672 pages), on a 426 MB host. That is the design's share of the swap: any pooled connection that serves every screen warms the whole catalog.
- **Robots and people share the pool.** 79.3% of requests are the service role's, through the same 10 connections; PostgREST refused 103 requests for want of one.
- **A round trip per query, across an ocean** (F1), so a page holds a Vercel function and several connections for seconds.
- **Three stores in one host**: Auth, Storage metadata, PostgREST and unused Realtime share the 426 MB.
- **Polling instead of telling**: the screens' pulses (`case_pulse` 10,269 calls at 372 ms) and the workers' loops exist because nothing in this topology can push.

Only the tiny host: the 8 s cancellations, the 77.8 s cache load, the nine-hour stall. Those go with a 2 GB machine. The rest returns at 50 firms.

### F10. Smaller residue in scope
`docs/DEPLOY.md` still describes flyee.club (Stripe at `:142`, a MUI X Premium licence key at `:134`, a bilingual waitlist, the `flyee.club` domain); `next.config.mjs:16` names MUI X Premium; `.vercelignore` excludes a folder that no longer exists. The production address `one-platform-two.vercel.app` is written into `packages/atendimento/escolhas.json`, the proposed Caddy `ask` and `deploy.yml:130`.

## 4. Single points of failure

| Point | What goes with it |
|---|---|
| The one Supabase project | production, development, the backups and the file copies at once |
| The shared VPS | every sweep, ONE's browser, the converters, the panel, OpenWA, the edge (the app's fallback `lib/jobs/while-used.ts` covers 55 sweeps and is well built, but it adds its load exactly when the database is slow) |
| `relogio.env` on the VPS | a key rotated on Vercel and not there stops the workers silently |
| The Vercel owner account on Hobby | who may deploy; the plan's terms |
| `VAULT_KEYS` | by design (documented); it sits in two places and in four containers |

## 5. Where cost grows first at 50 firms

1. **Database compute, driven by the request path, not by data.** One open case screen at work asks `case_pulse` every 1.5 to 2 s at 372 ms: about a fifth of one connection. One home view takes all 10 connections. Estimate: 150 users (50 firms × 3) with today's fan-out need a Medium or Large instance (assumption: US$60 to 110 a month) where the same data fits a Small.
2. **OpenWA memory**, if firms choose WhatsApp Web: 300 to 500 MB per connected number (the kit's rule of thumb, `compose.compartilhado.yml:9-11`, not measured). The 3 GB limit holds 6 to 10 numbers; 50 would ask 15 to 25 GB. The official API asks nothing.
3. **ONE's browser is one Chromium, one batch at a time** (`worker.ts`, `turn()`): filing waits in line as firms grow.
4. **Vercel Pro** (assumption: US$20 a seat) is owed from the first paying firm; `after()` work and pages that wait on 36 to 127 requests are billed there.
5. **AI spend** grows with cases by nature (the AI auditor's).
Not a concern: storage (138 MB today; documents at 50 firms are a few dollars), e-mail, Inngest.

The clock's idle polling is flat with firms, but each new feature has added a sweep, and several sweeps loop per firm.

## 6. Keep as it is

- Every vendor behind an adapter with a fake: it is why the topology can change without touching a screen.
- Files by signed URL, never through the app (`lib/files/*`).
- Claim-then-send in the database, and the clock's fallback while ONE is used.
- `receber.sh`: a deploy key that can run one command, a version tried with the server's keys before it replaces the running one, three versions kept.
- A worker on a Brazilian address for the courts, the DJEN and ONE's browser.
- One clock from the same commit as the app (one codebase, no second runtime).
- The vault in the backend, never in the database; the backup that refuses to copy it.
- CI with an embedded PostgreSQL: no shared database is needed to test.

## 7. Starting over: three topologies

Prices are list prices as I recall them, to confirm before any decision. Anthropic, Meta, Resend and Asaas are the same in all three.

### A. Same vendors, right-sized, one region
Supabase Pro in São Paulo: production on Small (2 GB), a second small project for development; Vercel Pro in `gru1`; the same VPS without Chatwoot once it retires, Gotenberg and the art browser started per job; Inngest deleted; managed daily backups plus a weekly `pg_dump` (with the `auth` schema) and a bucket sync to storage outside the project.
- **Fixes:** swap, 120 to 220 ms per round trip (to a few ms), prod = dev, backups in the same place, the plan's terms.
- **Does not fix:** 36 to 127 requests per page, the polling, the split deploy.
- **Monthly (assumption):** Supabase US$25 + Small 15 + Micro 10 − 10 credit = about US$40; Vercel US$20; the VPS as today (cost not known to me). About **US$60 plus the VPS**.
- **Migration:** 1 to 2 days and about an hour offline: new project, migrations, dump and restore of 147 MB with `auth`, copy two buckets, repoint Vercel and `relogio.env`, auth URLs. No code change.

### B. Fewer moving parts (recommended as the target, reached in steps from A)
The app, **one worker** and Postgres in São Paulo. The server reads over a direct SQL connection (postgres.js through the pooler, the role and JWT claims set per transaction, so RLS and `auth.uid()` work unchanged); supabase-js stays in the browser for sign-in and signed uploads only. The worker is one process with one job table: the app wakes it on enqueue (`NOTIFY` or one HTTP call), a slow timer catches what was missed, Chromium and LibreOffice start per job. The screens are told of a change by the server (SSE fed by `LISTEN`) instead of asking.
- **Fixes, beyond A:** one round trip (or one function) per screen; robots off the users' pool; about 70 thousand idle requests a day become near zero; five worker containers become one plus on-demand tools; PostgREST leaves the server path, so its schema cache stops mattering.
- **Hosting choice:** B1 keeps Vercel Pro for the web (direct SQL works from functions through the transaction pooler) and the VPS for the worker; B2 runs the app as a Node server beside the worker on one 8 GB machine in São Paulo (assumption: US$25 to 50), which removes the plan limits, the two secret stores and the two-target deploy, and allows a cache in memory for what is read 50 thousand times (`profiles`, `prompt_versions`, `platform_settings`), at the price of owning the web server.
- **Monthly (assumption):** B1 about US$60 plus the VPS; B2 about US$40 (Supabase) + US$25 to 50 (one machine) = **US$65 to 90 all in**, and it stays there at 50 firms on a Small or Medium database.
- **Migration:** large if done at once (1,198 + 769 call sites in 415 files), moderate in steps: (1) a `db.rpc(name, args)` with supabase-js's shape, a mechanical change since names are literals (`check:db-refs` already proves it); (2) the hottest screens first; (3) the worker's loops to the job table; (4) `.from()` reads last, or left on PostgREST. Estimate: 3 to 5 weeks of one engineer beside other work.

### C. One platform for app and worker, managed Postgres
Two services from one image on a platform with a São Paulo region (Fly.io, or the like), Postgres at Supabase or Neon in `sa-east-1`. One deploy, health checks, rollbacks and secrets in one place, no server to patch.
- **Fixes:** what B2 fixes in operations, without owning a machine.
- **Does not fit well:** OpenWA and ONE's browser want a long-lived machine with memory and a Brazilian address; they would stay on a VPS, so the count of places does not fall.
- **Monthly (assumption):** US$50 to 100. **Migration:** a Dockerfile, the standalone build, a new pipeline: 1 to 2 weeks, plus B's code work for the same gains.

**What I would do:** A this week (it is configuration), delete Inngest now, retire Chatwoot on its date, then B1's steps 1 to 3; decide B2 against Vercel Pro when the first paying firm arrives.

## 8. Open questions

- Which Supabase plan the project is on, and so whether any managed backup exists today.
- What the VPS costs, its real size, and what the containers really use (`docker stats`).
- How many of the 4 `wa_numbers` use OpenWA; whether the OpenWA container is needed at all today.
- GitHub Actions minutes a month (three jobs per push, up to 45 + 40 + 60 minutes of limits).
- Whether Supabase's SMTP is set to Resend (without it auth e-mails are limited to a few an hour).
- For the security auditor: the whole `relogio.env` in four containers; the service-role key on a shared VPS.
- For the background auditor: `while-used` adds 55 sweeps from each Vercel instance when the clock's mark is late, which is when the database is slowest.
- For the residue auditor: `docs/DEPLOY.md`, `packages/atendimento/base/bot` and `modelos/`, `packages/db/src/schema` with no caller.

# repo-ops · verification of the design's claims about CI, the deploy, the clock, the tests, the backup and the harness

Verified on 2026-12-08 against the work tree of C:/AppsProjects/one (HEAD 271778cd, 13 commits ahead of origin/main 087585af; four files of the Artes modified and uncommitted by another session: art-canvas.tsx, art-preview.tsx, art-preview.test.tsx, content-art/paint.ts). Read-only: git log/grep/ls-files/config, file reads, and the saved logs in REVIEW (ci-log.txt, deploy-log.txt, gh-runs.json). Nothing was run against a database or a server. Helper scripts written here: repo-ops-o3b.mjs, repo-ops-o9.mjs, repo-ops-latest.mjs, repo-ops-unreached.mjs.

Verdicts: confirmed = I saw it; corrected = the evidence says something else; unverifiable = not settled here.

## O1 · CI and deploy workflows — confirmed
- `.github/workflows/ci.yml:31-33`: `concurrency: group: ci-${{ github.ref }}`, `cancel-in-progress: true`. Run history (gh-runs.json): 13 of 101 CI runs cancelled.
- `.github/workflows/deploy.yml:101-103`: the production job has `group: vercel-production`, `cancel-in-progress: false`. The preview job (70-72) does cancel in progress.
- Both start on the same push to main with the same `paths-ignore` (ci.yml:17-25, deploy.yml:29-37); no `needs`, no `workflow_run`. In gh-runs.json every pair has the same `createdAt` second.
- Deploy has two jobs, `preview` and `production`. Production's steps: check secrets, checkout, setup-node 22, `npm install --global vercel@latest` (line 115; line 84 in preview), `vercel deploy --prod` (cloud build, blocking), "Sync the jobs with Inngest" (128-143), "Ship the clock to ONE's server" (152-169: `npm ci`, `node apps/web/clock/build.mjs`, `tar | ssh`).
- The Vercel CLI is NOT pinned: `vercel@latest`. deploy-log.txt shows two CLI versions in one run (68.7.0 and 68.6.0).
- The region is NOT in `apps/web/vercel.json`: the file holds only `installCommand` and `buildCommand`.
- So item 0.3's "Vercel CLI pinned, region in vercel.json" are both new work, as the design implies.

## O2 · line endings — confirmed
- `git ls-files .gitattributes` is empty and no `.gitattributes` exists on disk.
- `git config --get core.autocrlf` = `true`, from the system file `C:/Program Files/Git/etc/gitconfig`; the repository's own config sets none.
- Index: every text file is LF (4,115 `i/lf`, 9 binary). Work tree: 2,231 `w/crlf`, 1,880 `w/lf`, 4 mixed.
- Migrations: 378 files, all `i/lf` in the index; in this work tree 120 CRLF, 256 LF, 2 mixed (0187, 0215). pgTAP: 108 CRLF, 258 LF.
- `scripts/remote-db-gate.mjs:184` sends a migration's bytes as read from disk, so function bodies applied from this machine carry CRLF for the 120 files and LF from CI.

## O3 · the 13 pgTAP files — confirmed for pgTAP, corrected for the round trips
- 55 pgTAP files mark a profile `is_superadmin = true`. Claims are set with `set_config('request.jwt.claims', ...)`, directly or through a `pg_temp.sign_in` helper.
- Files that sign the operator in with a claim that has NO `aal` key: exactly 13: 0001, 0004, 0005, 0008, 0009, 0010, 0013, 0015, 0016, 0019, 0188, 0212, 0372 (repo-ops-o3b.mjs).
- Beyond the 13: 0002 (line 324) and 0020 (line 89) sign the operator in through a helper whose default is `'aal1'`. 0020:89 then calls `publish_prompt_version` and expects success; its latest definition (0372:30) checks `is_superadmin()`, so it breaks under the fence too: 14 files to change, not 13. 0002:324 only calls `second_factor_required()`. 0048, 0057 and 0375 sign the operator in at aal1 on purpose, to assert the refusal.
- "the round trips' stand-in that sign an operator in with no assurance level": not what the files say. The stand-in (`apps/web/src/lib/testing/embedded-db.ts:118-121`) sets whatever claims the test passes; the one round-trip file with an operator (`lib/deadlines/deadlines.db.test.ts:73`) signs every person in with `aal: "aal2"` (line 44). Three sign-ins without aal exist (panel.db.test.ts:188, 405; import.db.test.ts:156), none of an operator.

## O4 · hot pgTAP files — confirmed
`git log --oneline -- <file> | wc -l`: 0003_two_firms_isolation 65, 0012_grants_catalog_scan 27, 0009_account_deletion 22 (then 0041 17, 0045 13). The repository has 372 commits now.

## O5 · CI and deploy times — confirmed, with one limit
From ci-log.txt (run of 2026-12-08 02:03Z, 087585af):
- verify: 02:03:52 to 02:26:26 = 22 min 34 s by log lines (22 min 35 s). typecheck 02:06:36 to 02:20:17 = 13 min 41 s. lint 1 min 22 s, tests 3 min 41 s, build 2 min 25 s.
- database: 02:03:52 to 02:19:04 = 15 min 12 s by log lines (15 min 15 s). test:db:embedded 12 min 53 s, roundtrip 55 s.
- deploy (deploy-log.txt): 02:03:51 to 02:13:46 = 9 min 55 s: Vercel build 7 min 45 s, the Inngest sync 81 s, the clock 34 s. "7 to 10 min" is seen for this one run only; gh-runs.json holds no durations, so the lower bound is not verified.
- 2026-12-06: gh-runs.json has `CI push failure` and `Deploy push success`, both created 2026-12-06T07:42:31Z; the local reflog of origin/main shows d3c877d5 pushed at 2026-12-06T04:42:30-03:00.
- Not unique: of 27 failed CI runs in the saved history (2026-11-09 to 2026-12-08), 25 pushes had a successful Deploy created the same second.
- The "pass rate of the last 30 CI runs on main", which the design lists as unread, is in gh-runs.json: 24 success, 4 failure, 2 cancelled. Over all 101 CI runs: 61, 27, 13.

## O6 · the clock — confirmed, with two corrections
- Loops: `clock/conversor.ts:16` IDLE_MS 5,000 calls `claim_letterhead_paper` (lib/brand/letterhead-paper-work.ts:55); `clock/artes.ts:27` IDLE_MS 5,000 calls `claim_content_art` (lib/content-art/work.ts:114); ONE's browser `lib/court-browser/worker.ts:49` IDLE_MS 10,000 calls TWO claims per idle turn, `claim_court_login_check` then `claim_filing_batch` (backend.ts:162, 186), plus a `court_browser_beat` upsert every 60 s.
- Correction: decision 4 says the three loops move to `worker_wants()` every 10 s "so the wait a person feels stays at 10 s". Two of the three ask every 5 s today, so the wait for a letterhead and for an art doubles.
- `clock_beat` is written at the END of a beat (`clock/main.ts:32-36`, after `runSweeps` returns), carrying the beat's scheduled start as `at`. Its only reader is `lib/jobs/while-used.ts`: nothing alerts.
- Schedule: `lib/jobs/schedule.ts:49-55` `dueAt` is pure on the slot: a daily sweep is due only at the beat whose minute of day equals its time, an hourly one at its minute. `clock/main.ts:64` computes the next mark from the clock after each beat, so a beat that overruns skips the next slot whole (its own comment, lines 11-12), and whatever was daily or hourly at that slot is not run until the next day or hour. Also dropped, with no retry: a rare sweep left out by the 200 s budget (`sweeps.ts:35-37`), one that threw, and any slot that falls inside a stall or a restart. `last_run_at` does not exist anywhere in the repository.
- 105 sweeps (81 `every`, 7 `hourly`, 17 `daily`): the design's "105 sweeps" and "24 daily and hourly sweeps" are exact.
- The nightly backup is a sweep (`lib/backup-jobs.ts:14`, daily 03:00 UTC) and runs inside the beat, first among the rare ones.
- Deploy: `clock/receber.sh:70` runs `docker compose up -d --force-recreate --remove-orphans`, so every production deploy recreates all containers. deploy-log.txt shows relogio, navegador, conversor, conversor-office recreated and artes created.
- Correction: the compose stack has FIVE services (relogio, navegador, conversor, conversor-office which is Gotenberg, artes), four of them ONE's code. Phase 2's "stop the four worker containers" leaves Gotenberg unnamed, and "the VPS key files, one per container" does not exist today: all four share `/opt/atendimento/one/segredos/relogio.env` (compose.yml:22, 54, 106, 140).

## O7 · sweepWhileUsed — confirmed
- 7 call sites in 6 files: `app/(dashboard)/layout.tsx:54`, `app/(direito-do-passageiro)/acordo/[token]/page.tsx:93`, `app/c/[token]/page.tsx:45`, `app/c/[token]/assinar/page.tsx:31`, `lib/firm/pending-actions.ts:41` (the header's read, `readPendingCenter`), `lib/test-chat/actions.ts:166, 498`.
- It runs through `soon()` (Next's `after`), at most once per five minutes per server instance (a module variable), for a budget of 150 s, the sweeps flagged `whileUsed`: 56 of 105 today.
- It runs when `clock_beat` is older than 15 minutes, absent, malformed or more than 15 minutes in the future, and also when the read of the mark fails (`data` undefined gives `clockAlive` false): the design's "silent when the mark cannot be read" is a real change.
- Taking it out of the header's read leaves the six other call sites.

## O8 · migration count and rate — corrected
- 378 files in `packages/db/migrations` (0000 to 0399, 22 numbers unused).
- By commit date they span 2026-10-21 to 2026-12-08: 48 days, seven weeks, not ten. 43 arrived in the first commit. "Ten weeks" matches the repository's copy date (2026-09-30), which git does not show.
- Rate: 7.9 a day over 48 days (7.0 without the first commit's 43); 99 in the last 14 days, 7.1 a day. "About 6 a day" understates.

## O9 · superseded text and 0380 — confirmed
- repo-ops-o9.mjs: 2,706 `create function` statements for 2,051 names; 655 superseded; 49,314 of 189,891 lines = 26.0% of all migration text, 37.6% of function text; 249 files redefine a function first written elsewhere. `discard_file` has 18 definitions.
- `deadline_import_line`: 0354, 0360, 0380, 0382. The header of 0382 says 0380 was written from 0354's text and lost 0360's branch, and that it was found by pgTAP 0360 after 0380 was applied to the dev database. Nuance: 0380 and 0382 are in one commit (92907dab, 2026-12-07); "in production" holds because the dev database is the one production uses.

## O10 · remote-db-gate.mjs — confirmed
- Flags: `--apply`, `--test`, `--test-only`, `--keep-going`, `--only=` (lines 15-24). `--test` needs `--apply`; `--test-only` runs every pgTAP file on whatever `DATABASE_URL` names. The only refusal is a local host (61-64): nothing tells production from another project. npm scripts `db:gate:remote` and `test:db:remote` call them.
- The migration runner sets no `lock_timeout` and no `statement_timeout` (the only timeout is `statement_timeout = '120s'` in the test function, line 225). It takes an advisory lock and applies each file in one transaction.
- The ledger is `schema_migrations(version text primary key, applied_at timestamptz)` (112-115): no checksum.

## O11 · the backup — confirmed
- `packages/backup/src/index.ts`: every BASE TABLE of schema `public` found at run time, minus `backup_runs`, `connection_secrets`, `test_chats` (`tables.ts:19`), as gzipped JSONL, one file per table (parts of 50,000 rows), uploaded to the private bucket `backups` through the service client of the same project. No DDL, no `auth` schema, no storage objects. An empty table still uploads one empty file. Retention 30 days by default.
- `firm-files-copy`: a second private bucket in the same project (migration 0205), filled by the sweep `files-copy` every 30 minutes (`lib/files/copy-work.ts`), with tables `file_copies` and `file_copy_removals`.

## O12 · Inngest — confirmed, removal list incomplete
- `packages/jobs/src/index.ts` (18 lines) and `next.ts` (2); `app/api/inngest/route.ts` serves `functions: []`; deploy.yml:128-143 syncs; 30 test files hold `vi.mock("@flyee/jobs"`.
- Also to remove, not named by the design: `apps/web/package.json:45` and `packages/backup/package.json:16` (both depend on `@flyee/jobs`; left behind, `npm ci` fails on an unresolvable workspace), `apps/web/next.config.mjs:41`, `apps/web/src/middleware.ts:36` (the public route entry), the two `INNGEST_*` names in `.env.example`, the lockfile.
- The sync step fails on every attempt today: deploy-log.txt shows five attempts, each HTTP 500 "No functions registered within your app", 81 s, ending in a warning.

## O13 · embedded clusters — confirmed
`.cache/db-embedded` holds 53 folders with a `PG_VERSION`: `data` (the script's own, `run.mjs:131`) and 52 named `data-*`. Size not measured, by instruction. `.cache/` is git-ignored. 43 hold a `postmaster.pid`; none of those pids is a live postgres process now.

## O14 · the harness — confirmed, with a consequence
- `harness:check` = `scripts/sync-agent-harness.mjs --check`. It fails when AGENTS.md or a `.agents/skills/*/SKILL.md` bridge is stale, missing or orphaned; when "Where things stand" passes 3,000 characters; when CLAUDE.md passes 40,000; when `.codex/config.toml` lacks `project_doc_max_bytes` of 96 KiB or AGENTS.md exceeds it. It reads no migration and no source file.
- `harness:test` = `scripts/test-agent-harness.mjs`: runs the hooks of `.claude/hooks` on sample inputs and asserts their answers.
- `.husky/pre-commit`: `harness:check`, `harness:test`, `check:mui-classes`, then `lint-staged --concurrent 1 --cwd apps/web`. CI runs the first three in about 1 s.
- Consequence: every harness rule the design adds (refuse a numbered migration that redefines a function with a file, no new `claim_*` family, no new hash pulse, no new read through a server action, family counts) is new code of a kind `harness:check` does not have. The repository's existing homes for such rules are `scripts/check-db-refs.mjs` (reads migrations and code), ESLint's frozen list (`LEGACY_MODULE_IMPORTS`, 10 files, `lib/modules/boundary.ts:15-26`) and pgTAP 0012.

## O15 · the Drizzle mirror — confirmed
- `packages/db/src` (4 files) has no importer: the only `@flyee/db` references are `apps/web/package.json:35`, `next.config.mjs:37`, `.env.example:20` and the package's README. `schema.ts` holds about 140 tables of 313.
- Configs: `packages/db/drizzle.config.ts` and the tracked `packages/db/drizzle.pull.tmp.config.js`. `db:schema:pull` is `scripts/db-embedded/pull-schema.mjs` (root package.json:46).
- To edit with the removal: the `exports` and `studio` script of `packages/db/package.json`, CLAUDE.md lines 58, 110, 117, the README's section. `postgres` stays resolvable for `remote-db-gate.mjs` through `packages/backup/package.json:18`.

## O16 · CI settings — confirmed
- Both CI jobs: `ubuntu-latest` (the log says ubuntu-26.04), Node 24 (v24.22.3). The deploy uses Node 22.
- `NODE_OPTIONS: --max-old-space-size=6144` on the whole verify job (ci.yml:42).
- ESLint builds the type program: `eslint.config.ts:38` `project: "./tsconfig.json"`, with `tseslint.configs.recommended` and no type-aware rule.
- CI migrates from zero twice: ci-log.txt prints "Migrations: 373/373 applied." at 02:05:15 and at 02:18:08. Each takes about 3 s.
- vitest's default environment is `jsdom` (`vitest.config.ts:9`).
- Sizes of item 0b.1's "free cuts": the second migration is about 3 s, lint is 82 s in all, tests 221 s. The two costs are the type check (13 min 41 s) and pgTAP (about 12 min 50 s).

## O17 · the old test chat — confirmed for the five files, corrected for the route
- Five round-trip files call `start_test_chat` and import `lib/test-chat/actions`: conversations/agent, test-chat/test-chat, agency/agency, flight-alerts/watch, passengers/passengers (.db.test.ts).
- `lib/test-chat` holds `actions.ts` (544 lines: the chat's actions and the test firm's `readTestFirm`, `runTestFirmTool`), `test-chat.ts` (499, pure), `staging.ts` (48), two test files.
- Live code outside the chat that imports from it: `lib/whatsapp/media.ts` (staging), `lib/whatsapp/connections.ts` and `connections-read.ts`, `components/cases/person-fields.tsx` (`isTestChatPhone`), `flight-alerts/source.test.ts`.
- Correction: item 11 lists `app/t/[token]` as leaving. That folder also holds `test-firm-tools.tsx` and `tribunal/` (the test court), which the same item says stay; `page.tsx` serves the test firm's tools from the same address. Only `test-chat.tsx` and the chat branch of `page.tsx` can go (the audit's residue-8 says so).

## O18 · section 9, items 1 to 8
1. Drizzle mirror: nothing imports it (O15). Safe with the package.json and doc edits named there.
2. 686 icon files: NOT safe as written. `src/icons/icon-registry.tsx` imports all 431 phosphor files through the alias, and the design leaves the registry's cut undecided. Only the nexture folder's files not re-exported by a phosphor stub can go without it; any phosphor file removed breaks the registry's import, the type check and the build. I count 884 icon files and 159 distinct icons imported outside the registry; the exact 686 was not reproduced.
3. Dependencies and CSS: `@vidstack/react`, `react-dropzone`, `zod` have no import; `@mui/x-date-pickers` and `dayjs` only in four data-grid cells with no importer and in `components/product/picker-locale.ts` (no importer); `@mui/x-tree-view` only in a type augmentation (`theme/mui-extend.ts:321-323`, which must go with it). The four stylesheets are 522 lines exactly (369 + 67 + 81 + 5; `style/global.css:87, 88, 91, 92`). Two corrections: the 522 are INSIDE the 1,190, not beside them (the eleven files sum to 1,190); and `navigation/pagination.css` (162 of the 1,190) styles `MuiPagination` and `TablePagination`, which `components/data-grid/data-grid-pagination.tsx` renders for `data-table.tsx`, imported by 17 operator screens.
4. Unreachable files: the nine data-grid cells (autocomplete, date, date-filter, date-time, date-time-filter, input, input-filter, select, slider), `charts/mark/custom-chart-mark.tsx`, `charts/tooltip/*`, `hooks/use-chart-palette.ts`, `hooks/use-chart-tooltip-data.ts` and `admin/billing/components/offer-preview.tsx` have no importer and are in no catalog.
5. Leftovers: the seven docs are ASAAS-GO-LIVE, BILLING-AUDIT, BILLING, HOME-COPY, SEO, TRACKING, PLANO-IMPLEMENTACAO (2,036 lines; DESIGN.md is not among them and must stay, the marketing skill reads it). BILLING.md is named in 10 code files and one README. Not named by the design: `docs/SEO.md` is named by `.claude/hooks/marketing-guard.mjs:68`, `marketing-lint.mjs`, the `marketing-page` skill and three source files; TRACKING.md by six source files; BILLING-AUDIT.md, HOME-COPY.md and PLANO-IMPLEMENTACAO.md by one or two each. Nothing fails to build, but the hook would send sessions to a file that is gone. `.vercelignore` excludes `(dashboard)/ui`, which does not exist; `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY` are read by no code; `apps/web/.next-verify/_events.json` and `trace` are tracked and named nowhere.
6. Database: `notice_optins` has no app code and no live function names it, but pgTAP 0003 (lines 374, 1027, 1206, 1250) and 0041 (five lines) do, and 0088's header says the old agreements "stay on record" (0 rows per the audit; not re-read by me). `record_ai_spend` has no caller in code or SQL; pgTAP 0019 calls it five times. Of 26 names on the audit's list none has a caller in non-test TypeScript; pgTAP files call 23 of them, among them the hot files 0003 and 0012. Two, `content_art_json` and `firm_content_art`, were written in 0387 on 2026-12-07 for the Artes, which another session is editing today. The indexes and the 36 grants were not checked: they need the catalog.
7. The kit's bot and templates: no code, test or CI step of ONE reads `packages/atendimento/base/bot`, `modelos/next` or `modelos/react` (the one test that opens the package reads `escolhas.json`). Left dangling: `kit.json` lists 23 bot files and 17 template files with hashes, and `modelos/implantacao/compose.yml:81` builds `../../base/bot` for a service `robo` that ONE's override parks in a profile. Whether `docker compose config` in `pilha-one.sh:76` accepts the missing folder was not run. `modelos/implantacao` must stay: `pilha-one.sh:11` reads it.
8. Work with no product effect: `org_entitlements` is awaited in `lib/member/context.ts:109` on every request; the pgTAP run on the hosted database is two npm scripts and two flags (O10), also named in CLAUDE.md's Safety section; ESLint's type program and the second migration are as in O16; the 52 clusters as in O13; no migration names a publication and no code opens a channel (the hosted project's own state was not read by me). The shell's and the loaders' repeated reads are outside this task.

## O19 · two stores of secrets — confirmed
- Nothing compares them. `docs/DEPLOY.md:305-308` says a key added or changed at Vercel has to be put in the VPS file by hand; `receber.sh:19` only checks that the file is readable.
- The clock's own entry files require `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (all four), `VAULT_KEYS` (the browser), `ONE_OFFICE_URL` (the converter, set in compose).
- Names the sweeps' code reads, which the clock therefore needs too (names only): `DATABASE_URL`, `BACKUP_RETENTION_DAYS`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENROUTER_API_KEY`, `RESEND_API_KEY`, `VAULT_KEYS`, `META_APP_ID`, `META_APP_SECRET`, `META_CAPI_TOKEN`, `OPENWA_URL`, `OPENWA_API_KEY`, `CHATWOOT_URL`, `CHATWOOT_PLATFORM_TOKEN`, `ASAAS_API_KEY`, `ASAAS_BASE_URL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `ESCAVADOR_API_TOKEN`, `JUDIT_API_KEY`, `FLIGHTAWARE_API_KEY`, `REDEMET_API_KEY`, `SERPRO_CONSUMER_KEY`, `SERPRO_CONSUMER_SECRET`, `PAGESPEED_API_KEY`, `NEXT_PUBLIC_SITE_URL`, `SITES_ROOT`, and the switches `DJEN_CAPTURE`, `JURIMETRICS_CAPTURE`, `COURT_TRACKING`, `COURT_AGGREGATOR`. This is the set read under `lib`, `modules` and `packages/*/src` (60 names in all); which of them the bundle really reaches was not traced.

## O20 · suite sizes — confirmed
- pgTAP: 366 files, 85,632 lines, 5,553 planned assertions (sum of every `plan(n)`). The CI run measured in O5 was at 087585af: 361 files, 5,512 assertions, 373 migrations.
- Round trips: 38 `*.db.test.ts` files, the same 38 the root script `test:db:roundtrip` lists.
- vitest in apps/web: 322 test files (284 besides the 38). The measured run had 318 (280 passed, 38 skipped). Packages: 80 test files.

## Added
- X1 · "64 soon() sites" (decision 4): I count 58 call sites in 48 files outside tests and the definition. The audit's fact line says 64 in 54. Minor.
- X2 · "nothing warns anybody when the clock stops": confirmed in code; `clock_beat` has one reader, the fallback.
- X3 · "`/c` gets an error boundary": confirmed as missing today; the only `error.tsx` is `app/(dashboard)/error.tsx`, and there is no `global-error.tsx`.
- X4 · "the journeys' stand-in holds one connection": confirmed, `embedded-db.ts:37` `max: 1`.
- X5 · "`claim_*` families at 52": confirmed, 52 defined and 52 called.
- X6 · pgTAP 0012, `check:db-refs` and the backup read only `public`: confirmed (`0012` filters `nspname = 'public'` in 12 places; `check-db-refs.mjs:81, 93, 101`; `backup/src/index.ts`).
- X7 · `pg_stat_statements` in the embedded Windows build: confirmed, the control file is in `.cache/db-embedded/node_modules/@embedded-postgres/windows-x64/native/share/extension/`. `run.mjs` sets no `shared_preload_libraries` today.
- X8 · today's 10 core files that import a module: confirmed, `LEGACY_MODULE_IMPORTS` has 10 entries.

## Not in the design, and it should be
- `apps/web/next.config.mjs:30-31` sets `eslint.ignoreDuringBuilds` and `typescript.ignoreBuildErrors`: the Vercel build never fails on a type or lint error. Until the deploy waits for CI, and on the emergency path afterwards, nothing else checks types.
- Function bodies as files (decision 6, item 0.4) need four scripts changed, each reading only `packages/db/migrations` today: `scripts/db-embedded/run.mjs:41`, `scripts/remote-db-gate.mjs:31`, `scripts/check-db-refs.mjs:30`, `scripts/prepare-supabase-local.mjs:5`. Item 0.4 is sized at one day and names none.
- Every production deploy recreates the clock container, and a slot that falls in the restart is lost with its daily or hourly sweeps (O6). At the push rate the design assumes (150 to 200 a month) this is a second source of dropped sweeps besides the stall, also ended by `last_run_at`.
- GitHub keeps one pending run per concurrency group: with `cancel-in-progress: false` a newer queued run replaces the older queued one. "Runs queue" (section 5) would then mean intermediate pushes are skipped, not deployed late. This is from GitHub's documentation as I remember it, not read in this session; the saved history shows 1 cancelled Deploy run of 148.

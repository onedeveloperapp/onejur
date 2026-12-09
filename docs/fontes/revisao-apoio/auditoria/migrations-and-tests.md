# Migrations, tests and the cost of verifying a change

Dimension `migrations-and-tests`. Read-only review of the tree as it is on disk on 2026-12-08 (378 migration files, two more than the 376 the hosted project had applied). Nothing was run except three read-only harness scripts and the hooks with a sample payload; no suite, no database, no external service. Counts come from scripts over the files (kept beside this report as `_mt_*.js`); what was not measured says so.

## 1. What exists

| Thing | Size | Source |
|---|---|---|
| Migrations | 378 files, 190,269 lines, 9.75 MB | `packages/db/migrations` |
| `create [or replace] function` statements | 2,706 for 2,051 names | parser over every file |
| Function text | 131,315 lines (69% of all migration lines) | same |
| pgTAP | 366 files, 85,632 lines, 5,553 planned assertions | sum of `plan(N)` |
| Web vitest | 322 files, 61,622 lines, 2,396 `it`: 38 round trips (15,023 lines), 30 component files (5,007), 254 others (41,592) | `apps/web/src` |
| Package tests | 79 files, 19,442 lines, `node --test` | `packages/*` |
| Browser tests | 1 file, 14 tests, built with no database, not in CI | `apps/web/e2e/baseline.spec.ts`, `playwright.config.ts:47-48`, `ci.yml` |
| Drizzle mirror | 8,485 lines, 141 of 313 tables, last generated 2026-11-03, no importer | `packages/db/src/schema` |
| CI | two jobs, `verify` (9 steps in a row, 6 GB heap) and `database` | `.github/workflows/ci.yml:36-77` |

## 2. Question 1: how much of the migrations is superseded text

Measured on every file, not sampled. For each `create function` the parser takes the text up to the `;` after its closing dollar quote, groups by name, and counts every definition but the last as superseded. (36 names change their argument list between definitions; the live database has 2,057 functions for 2,053 names, so real overloads are four and the error is negligible.)

- **655 superseded definitions, 49,314 lines, 2.46 MB: 25.9% of all migration lines and 37.6% of all function text.** Live function text is 82,001 lines.
- 384 names were redefined at least once: 257 twice, 70 three times, 57 four times or more.
- 249 of the 378 files redefine a function first written in another file; 66 files hold nothing but redefinitions.
- By the era of the first definition, the superseded share is 41% (0000-0099), 51% (0100-0199), 39% (0200-0299), 17% (0300-0399): the newest text simply has not been rewritten yet.
- Median distance between a redefinition and the one before it: 28 migrations; 162 of the 655 came within five.

| Function | Versions | Superseded lines | Live lines |
|---|---|---|---|
| `case_standing` | 6 | 2,600 | 546 |
| `firm_cases` | 9 | 2,516 | 451 |
| `one_work_acts` | 8 | 1,901 | 310 |
| `notice_candidates` | 6 | 1,626 | 364 |
| `firm_today` | 12 | 1,429 | 224 |
| `case_pulse` | 13 | 1,165 | 151 |
| `discard_file` | 18 | 772 | 75 |

Not measured, and smaller: prompt texts written again (171 statements on `prompt_versions`, 4,685 lines, of which the old versions stay as data by the owner's decision), settings updated again, and tables whose columns are spread over files (407 `add column` for 312 `create table`). Nothing is ever removed: **0 `drop table` and 0 `drop column`** in 378 files, against 132 empty tables in the live database. Functions with no caller found (the 280 candidates of the facts) hold 12,511 live lines, 23,271 counting their old versions.

A squashed baseline is therefore about 141 thousand lines at most (82,001 of functions plus 58,954 of everything else), before any removal. The squash alone removes a quarter; the larger gain is elsewhere (below).

### The design defect behind the number

A change of three lines in a 500-line function is written as a new copy of the 500 lines. Three consequences, all independent of the host:

1. **A redefinition copied from a stale version silently drops a branch.** `0382_deadlines_brought_module_again.sql:4-12` says it: 0380 rewrote `deadline_import_line` from 0354's text and lost what 0360 had added; it reached the hosted database and was found only by another session's whole-suite run. With several sessions in one tree this is a standing risk for every one of the 384 redefined names.
2. **Aggregator functions are rewritten by every feature.** `discard_file` was redefined in 18 migrations (each feature that keeps a file adds its branch), `case_pulse` in 13, `firm_today` in 12. Git cannot merge two sessions' changes to the same function, because each is a new file.
3. **The diff of a change cannot be reviewed.** A reader of `0399_content_title_words.sql` sees a whole function, not what moved in it.

## 3. Question 2: what verification costs, and what dominates

Nothing was run. What is on record:

| Step | Reported time | Source |
|---|---|---|
| `npm run ci:verify` | about 10 min on the machine when idle | session notes of the team |
| Web typecheck | 46 min (2026-11-25), about 70 min (2026-12-07) under load; once 38 min stuck at 2 s of CPU | same |
| Whole pgTAP suite | over an hour under load | same |
| CI limits | `verify` 45 min, `database` 40 min | `ci.yml:38,62` |
| Three harness scripts of the pre-commit | 13.5 s (one run, loaded machine) | measured here |

What dominates, from the code (per-step times in CI: not verified):

- **One TypeScript program, built twice in CI and again at every commit.** The app is one `tsc` program (the repository holds 3,018 TypeScript files, nearly all reached by it) that needs a 6 GB heap in CI (`ci.yml:41-42`: "the first run on a push ran out of it"). `eslint.config.ts:38` sets `parserOptions.project`, so `next lint` and every `eslint --fix` of the pre-commit build that same program again, although **no enabled rule uses type information** (`tseslint.configs.recommended`, lines 63-125). `.husky/pre-commit` runs lint-staged with `--concurrent 1` because "parallel eslint instances OOM-crash": the cost of that one line.
- **The database suite is strictly serial.** `scripts/db-embedded/run.mjs` applies each migration in its own transaction, then runs 366 pgTAP files one after another on one connection (`max: 1`, lines 152, 203, 242). Each file builds its own two firms by hand: `auth.users` is inserted in 359 files, 7,881 `insert into` lines in all.
- **CI migrates from zero twice**: `ci.yml:76,78` runs `test:db:embedded` and then `test:db:roundtrip`, and each starts `run.mjs`, which drops the database and applies all 378 files again, though `--then` exists to chain them (`run.mjs:11`).
- **The runner prints no time** per migration or per test file, so nobody knows which twenty files are the hour.
- **215 pure `.test.ts` files run under jsdom.** `vitest.config.ts:9` sets jsdom for all; only 75 files opt into node, and of the 215 that do not, 15 mention `document`, `window` or a render. Each pays a browser environment it never touches (per-file cost not measured).
- **One data folder per checkout.** `run.mjs:131` fixes `.cache/db-embedded/data`, so two sessions' runs kill each other and sessions take turns on an hour-long suite. The workaround is on disk: **52 private `data-*` clusters** in `.cache/db-embedded` (the one measured holds 419 MB; the rest not sized).

Because the whole costs an hour, sessions verify parts. `docs/HISTORICO.md` records "the typecheck of every file it touches and what they import" as the check of a slice (lines 316, 322) and "the suite was not run whole between the two days" (line 107) when a defect passed. That is the real price: defects found a day late, on the shared database.

## 4. Question 3: what the tests buy

### pgTAP: rules, not structure. Keep its substance.

Of the 5,553 assertions, 2,586 are `ok`, 2,211 `is`, 683 `throws_ok`; assertions of structure (`has_table`, `has_column` and the like) are 2. Ten files read (`0003`, `0012`, `0025`, `0037`, `0101`, `0188`, `0256`, `0320`, `0392`, `0399`): each signs in as a person of firm A, calls the real function, and asserts the answer, the refusal for firm B (`42501` in 202 files) and often the audit row (121 files name `audit_events`). `0012_grants_catalog_scan` and `0003_two_firms_isolation` scan the catalog, so a new table is covered without anyone remembering: the best tests in the repository.

Three defects in how it is organised:

- **One test file per migration, not per rule.** 366 files for 378 migrations; the deadlines' behaviour is spread over 8 files, the filing's over 15. When a function is redefined, its older tests must still pass or be edited: 105 of the 366 files were changed after creation.
- **Hot files.** `0003` was touched in 65 of 369 commits, `0012` in 27, `0009` in 22, `0041` in 17, `0045` in 13. `0003` is 1,286 lines of which 968 are hand-written fixture before the first assertion. Every new table, decision or kind edits the same files from several sessions at once; two tables missed `0012` on 2026-12-07.
- **No shared fixture.** `pg_temp.sign_in` is defined again in 229 files, `got` in 214, `as_backend` in 120: 1,205 helper definitions in all. About 15 lines of test per assertion.
- A minor class re-asserts seed text: 53 lines check that a prompt contains a phrase (`0392` is nothing else). They detect an edit, not a behaviour.

### The three layers do overlap, by construction

By name, 1,375 of the 2,051 functions appear in a pgTAP file. Of the 1,036 RPC names the code calls, 958 appear in pgTAP, 116 in a round trip, and **all 116 are also in pgTAP**; 78 appear in neither (round trips reach more through the workers they call: this counts names written in the test files).

- **Round trips** (38 files) run the app's workers against the embedded database with fake vendors. They prove the seam between a TypeScript worker and its SQL functions, which nothing else does, but they re-walk states pgTAP already asserts (`drafts.db.test.ts`: "refuses the approval while a source is outside the library", also in `0032`). They run over a **hand-written emulation of supabase-js and PostgREST** (`lib/testing/embedded-db.ts` and `embedded-select.ts`, 572 lines). The team's notes record that screens were never run against real PostgREST, and three defects that were the emulator's (a `column::type` select, timestamps as `Date`, JSON encoded twice).
- **Vitest units** (ten read: `pending`, `today`, `message-jobs`, `court-robot/runner`, `filing-card`, `books`, `jobs/registry`, `copy-rules`, `whatsapp-rules`, `drafts`) are behaviour-named and mostly test pure readers of a function's JSON answer. Good tests. But **22 files read the migrations' SQL with regular expressions** to prove that a TypeScript list equals a check constraint or the arms of a `case` (`lib/cases/standing.test.ts:20-41`, `lib/deadlines/deadlines.test.ts:34-51`; 7 of them read all 378 files). They exist because every vocabulary lives twice, in SQL and in TypeScript, with no generated type between them.
- `scripts/check-db-refs.mjs` (273 lines) is a text reader that does by pattern what generated database types would do in the compiler; its header says what it cannot read it skips.
- The Drizzle mirror, generated to be those types, covers 141 of 313 tables, is five weeks stale and is imported by nothing (`grep "@flyee/db"` finds only `next.config.mjs:37` and `package.json:35`).

So one rule is typically tested in pgTAP (the SQL), in a unit test (the reader of its answer), in a sync test (its words against the SQL text) and sometimes in a round trip (worker plus SQL). The root cause belongs to the functions' auditor (the rule lives half in PL/pgSQL, half in TypeScript); its cost lands here as four harnesses.

### What no test covers

The logged area has no automated browser test: `e2e/baseline.spec.ts` builds with the Supabase address blank, covers the public site and the redirects, and CI does not run it. Screens are verified by agent walks against the hosted database, which is production.

## 5. Question 5: the overhead on each edit and commit

| Moment | What runs | Cost | Verdict |
|---|---|---|---|
| Every Write or Edit | 5 node processes (`.claude/settings.json`: 2 before, 3 after) | about 0.4 s each on the loaded machine (one sample) | cheap in time |
| Every edit under `(dashboard)` or `components/product` | `product-screen-guard.mjs` writes a reminder plus a digest of `catalog.json` into the session | **55,448 bytes per edit** (measured), about 14 thousand tokens; `marketing-guard` 21,014 bytes | does not earn it: forty edits of a screen repeat 2.2 MB of the same text |
| Every edit | `product-lint.mjs`, `marketing-lint.mjs` | reads one file | earns it |
| Commit | `harness:check`, `harness:test`, `check:mui-classes` | 13.5 s measured | should run only when their files changed |
| Commit | lint-staged: prettier, then `eslint --fix` (which runs prettier again as a rule) with the typed parser | builds the app's program per run; forced serial by OOM | fix `eslint.config.ts:38` |
| Every session | `CLAUDE.md` 39.9 KB (capped by `harness:check`), `apps/web/CLAUDE.md` 15.8 KB, rules 41 KB | about 25 thousand tokens before any work | the cap works; keep it |

The maps a session is told to read first are far past reading: `docs/HISTORICO.md` 918 KB in 450 lines, `apps/web/ARCHITECTURE.md` 347 KB, `packages/db/README.md` 96 KB in 147 lines, the `product-screen` skill 109 KB.

## 6. Risks in the migration path itself

- **Tests run in the production database.** `scripts/remote-db-gate.mjs:205-270` runs the pgTAP files against the hosted project, which is also production: each file inserts users and firms and writes shared rows (69 files write `platform_settings`) inside a transaction it rolls back, holding locks the live app waits on. Wrong at any size of host.
- **No checksum in the ledger.** `schema_migrations(version, applied_at)` (`remote-db-gate.mjs:112-115`): an applied file edited later is undetectable (git shows 3 migration files changed after their first commit; the notes record a half-written 0120 applied).
- **No `lock_timeout` on apply** (`remote-db-gate.mjs:183-193`): DDL queues behind any reader and everything queues behind it; the notes record the clock stalled by a dry run.
- **Schema and code ship by different hands.** `deploy.yml` applies no migration and does not wait for CI; `docs/HISTORICO.md:98` records `/atendimento` in error for an hour between a deploy and its migration.

## 7. What to keep as it is

- The pgTAP tests' substance: real calls as a signed-in person, two firms in every file, refusals asserted. And the two catalog scans.
- The embedded PostgreSQL runner with no Docker, its Supabase shim and `--only`.
- Adapters with fakes and contract tests on `node --test`: fast and honest.
- The remote gate's refusals (unknown database, unknown history, advisory lock).
- The copy rules as tests, the cap on `CLAUDE.md`, the lint hooks.
- Secure-by-default privileges (`0000_init.sql:40-45`) with `0012` holding the allowlist.

## 8. Question 4 and the from-scratch design

### Schema as code

```
packages/db/
  schema/                     the truth, declarative, by domain
    platform/                 roles, default privileges, is_org_member, require_aal2
    tenancy/ cases/ conversations/ filing/ publications/ deadlines/
    hearings/ finance/ marketing/ modules/passageiro/ ...
      tables.sql  policies.sql  triggers.sql
      functions/<name>.sql    one function per file
    seeds/                    reference data, settings, prompts/<task>/v<N>.md
  migrations/                 only what changes stored data: tables, columns, indexes, moves
  types.ts                    generated from the schema
  tests/<domain>/*.sql  tests/invariants/*.sql  tests/fixtures.sql
```

- **Functions, policies, grants, triggers and views are repeatable objects**: one file each, applied again when its hash changes, in the deploy's single transaction (`check_function_bodies` off while loading, a validation pass after). A three-line change is a three-line diff that git merges or conflicts on. This alone ends the 26% of superseded text, the lost-branch class and the 66 redefinition-only files.
- **Tables change through versioned migrations** generated by a diff between the declarative tree and the last state (two embedded databases, no Docker needed), reviewed, with a checksum in the ledger and `lock_timeout` set.
- **Types generated from the schema** make every `.rpc()` and `.from()` a compile error when wrong. They replace `check-db-refs`, the Drizzle mirror and the 22 tests that read SQL text. A vocabulary (states, reasons) is declared once.
- **The deploy applies migrations before promoting the app**, on a staging project first; no test ever connects to production.

### Cutover, with 376 files already applied

1. Choose a cut number N. Apply 0000..N to an embedded database, dump schema and seed tables, and split the dump into the tree by script.
2. **Equivalence gate**: database A from the old chain, B from the new tree; compare the catalogs (each function's definition by hash, columns, constraints, indexes, policies, privileges, triggers) and checksums of seed tables. Zero difference, checked in CI until the old chain is deleted.
3. Hosted project: compare its catalog with B, read-only, since it may have drifted. Reconcile drift by an explicit migration. Then, in one transaction that touches no product table, keep the old ledger as `schema_migrations_legacy` and stamp the baseline as applied.
4. **Create the São Paulo project from the baseline**, never from the 378, and move the data with a data-only dump (147 MB: minutes). Squash before creating it: that is the cheap moment.
5. Tag the old chain in git and delete it from the tree.
6. Removals (the 132 empty tables, the callerless functions) come after, as ordinary reviewed migrations, never inside the squash, so step 2 stays provable.

Effort, estimated: the split script and the equivalence gate 3 to 5 days; moving the tests by domain can follow at leisure.

### Test pyramid, each rule tested once

| Layer | What it tests | Runner | Target |
|---|---|---|---|
| Pure rules | forum, deadlines, readers of answers | `node --test`, vitest in node | 1 min |
| Database rules | each function's rule and its refusals, by domain, shared fixture (`tests.two_firms()`, `tests.sign_in()`) | pgTAP, 4 workers, each on a copy of a migrated template database cached by the schema's hash | 3 min |
| Invariants | RLS on, grants allowlist, isolation, generated from the catalog | pgTAP | seconds |
| Seams | a worker against the real database through the real data layer, only where a worker exists | vitest, same template | within the 3 min |
| Journeys | 5 signed-in walks on a seeded database with real PostgREST | Playwright in CI | 3 min |

Whole verification: **8 minutes of wall clock in CI** on parallel jobs (lint 1, types 3 with project references per package, units 1, database 3, build 4, journeys 3); **under 2 minutes locally** for what a change touches; **under 10 seconds per commit** (format and untyped lint of staged files).

### What can be done this week, without a redesign

1. Remove `project` from `eslint.config.ts:38`.
2. Chain the CI database job in one `run.mjs` so it migrates once.
3. Print milliseconds per file in `run.mjs`; add `--data` so sessions stop colliding, and delete the 52 stale clusters.
4. `environment: "node"` as vitest's default; jsdom for `*.test.tsx`.
5. Make the product guard inject its catalog once per session.
6. `lock_timeout` and a checksum in the remote gate; stop `test:db:remote` on the hosted project.
7. Delete the Drizzle mirror and `drizzle.pull.tmp.config.js`.

## 9. Design or host

Everything here is design: it costs the same on any database host, and is paid on the development machine and in CI. The one overlap with the host is the pgTAP run against the hosted project, which is wrong at any size and merely hurts more on a Nano.

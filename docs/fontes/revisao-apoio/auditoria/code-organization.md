# ONE review: how the TypeScript is organized (code-organization)

Read on 2026-12-08, from the tree as it is on disk. Nothing was built, run against the database or changed. Counts come from `grep`/`wc` and from one read-only script of mine (`out/_codeorg_dead.mjs`, textual import and export scan); the facts files are cited as "code-facts" and "db-facts". Estimates are marked as estimates.

## 1. Verdict in short

The repository is not full of dead code. It is full of **live code written two to four times**. The file-level dead rate in `apps/web/src/lib` is zero (610 files scanned, 2 without an importer, both are bundler entries of `clock/build.mjs:77,90`), and in `app/` it is one file. The weight comes from four design choices that would recur at any size of host:

1. **The database answers in untyped `jsonb`, and TypeScript re-declares every shape by hand.** 1,084 of the 2,057 live functions return `jsonb` (db/functions.json); the supabase client carries no generated `Database` type (no `createClient<...>` anywhere in `packages/auth` or `apps/web`); so every answer is `any`, and each feature re-types it with a snake_case type, a camelCase type and a mapper between them.
2. **Rules live in two layers at once.** CLAUDE.md rule 1 says rules are pure tested TypeScript; `apps/web/CLAUDE.md` says "no rule is decided in TypeScript" and every write goes to the database function that owns the rule. Both are true in the code, so the biggest rule of the product (who has a case and why) exists as a 1,070-line TypeScript function and as a 546-line PL/pgSQL function, kept in step by a 389-line comparison test.
3. **No data-access layer.** 421 non-test files call `.rpc(` or `.from(` directly (code-facts: 1,198 + 769 calls). Reads sit in `lib/*/facts.ts`, `lib/*/*-read.ts`, `app/**/page.tsx`, `app/**/load-*.ts`, `app/**/*-state.ts`; writes in 127 `"use server"` files.
4. **No shared scaffolding for a server action or a form.** 625 exported server actions in 20,951 lines repeat the same eight steps; the views carry 1,988 `useState` calls with 239 hand-rolled "pending" and 222 hand-rolled "error" states.

What is well built, and should stay as it is, is listed in section 8.

## 2. What exists (measured)

| Area | Files | Lines (no tests) | Note |
|---|---|---|---|
| `apps/web/src/lib` | 610 | 112,342 | 15% comment lines (16,734), `cases` alone 25,023 |
| `app/(dashboard)` | 487 | 118,110 | `casos` 28,529, `admin` 17,838, `settings` 13,648 |
| `components` | 221 | 32,153 | 28 files (1,811 lines) with no importer |
| `modules/direito-do-passageiro` | 54 | 7,089 | |
| `icons` | 883 | 37,069 | 333 files (23,868 lines) with no importer (residue auditor) |
| `packages` | 278 | 53,866 | `db` mirror 8,455 of it, `presence` 5,386, `rules` 5,264 |
| TS tests | | 81,903 | |
| SQL migrations / pgTAP | 376 / 364 | 190,110 / 85,796 | 2,706 function definitions for 2,051 names |

Repository age: about ten weeks, 369 commits. Live data: 5 firms, 30 cases (host-facts).

## 3. Question 1: the layers as built, and one shape written three or four times

**Layers CLAUDE.md describes:** pure rules in `packages/rules`; vendors behind adapters; a page reads with the session and hands plain props to a client view; every write is a server action that calls the database function owning the rule; "ORM: Drizzle".

**Layers as built:** PL/pgSQL is the business layer (1,479 plpgsql + 577 sql functions, 3.1 MB of source). TypeScript is (a) a transport and re-typing layer over it, (b) the AI and vendor orchestration (`*-work.ts`, 74 files, 16,237 lines), (c) the views. Drizzle is not used at all (section 5). `packages/rules` is real and used (164 importing files) but covers only the rules computed in the backend; everything else is decided in SQL.

Five chains, each verified in the files:

| # | The one thing | Where it is written | Lines |
|---|---|---|---|
| 1 | **Who has a case and why** | `caseNow()` in `lib/cases/now.ts:391-1464` (one function, 1,073 lines); `case_standing` in `0364_general_first_cases.sql:1135` (546 lines, the longest live function, 29.1 kB), redefined whole in 6 migrations (494+508+514+539+545+546 = 3,146 lines of SQL history); the list of reasons again in `lib/cases/standing.ts:24-66`; `lib/cases/standing.db.test.ts` (389 lines) reads every case both ways and compares. Migration 0111's own header says why: "if it had a rule of its own it would say another person than the case does". | ~2,050 live + 389 test |
| 2 | **A task's card** | `task_card` SQL, 32 keys (`0320_tasks.sql:1507-1545`); `TaskCard` type, 28 fields (`lib/tasks/tasks.ts:35-64`); `readTaskCard` mapper (`tasks.ts:93-131`); the board envelope again as `BoardRead` (`tarefas/page.tsx:10-21`), mapped at `page.tsx:58-82` into `TasksState` (`tasks-view.tsx:52-74`). | 39 SQL + ~150 TS |
| 3 | **A hearing's row** | `firm_hearings` SQL (139 lines, redefined in 0037, 0078, 0251); `RawRow` snake type (`lib/hearings/facts.ts:100-130`); `HearingRow` camel type (`facts.ts:30-80`); `toRow` mapper (`facts.ts:155-191`). The list then needs two more round trips to finish its own rows: `firm_team` to turn ids into names (`facts.ts:146`, 16 call sites of `firm_team` in the app; db-facts: 7,382 calls, 1,284 s) and `firm_hearings_unwarned` (`facts.ts:198`). | 139 SQL + ~160 TS |
| 4 | **The kinds of a hearing** | table check `0037_hearings.sql:227`; the save function's own check `0037:439`; the AI's output schema `0040_publication_reading.sql:200`; SQL label maps `0038:429` and `0342:70`; `HEARING_KINDS` + `isHearingKind` + `KIND_KEY` (`lib/hearings/hearings.ts:13-63`); the catalog. Six places for four words. Across the app: 175 `as const` lists in `lib`, 91 `is*` guards, 395 `*_KEY: Record<...>` label tables, 96 error-code tables, against 321 `check (... in (...))` constraints in SQL. | |
| 5 | **A task's input** | `saveTask` validates in TypeScript (`lib/tasks/actions.ts:62-97`), then `save_task` validates again (`0320_tasks.sql:1041-1110`). They already disagree: TS cuts the title at 400 characters and the notes at 5,000 (`actions.ts:66-67`); SQL refuses a title over 160 and notes over 4,000 (`0320:1081,1084`). A 300-character title passes the first and is refused by the second. | 36 TS + 70 SQL |

Also of the same kind: `WAIT_PLACE` (55 lines, `lib/cases/advance.ts:88`) against `wait_owner` (redefined in 5 migrations), compared by the same test (`standing.db.test.ts:383`); `lib/import/names.ts` against `import_names_match` (0032, 44 lines). 46 migrations cite a `lib/...ts` file or `@flyee/rules` as the other copy of what they hold.

## 4. Question 2: the plumbing per feature

Two features end to end (lines, tests apart unless said).

| Layer | Tasks and POPs | Hearings (without the Agenda's own screen) |
|---|---|---|
| SQL migrations | 2,220 (`0320` 2,150 + `0325` 70; 39 functions, 22 return jsonb, 132 `jsonb_build_object`, 69 grant/revoke lines) | 3,432 (`0037` 1,602 and six later ones) |
| Pure rule (`packages/rules`) | 151 | part of `deadlines`/`sessions` |
| `lib/<feature>` | 1,212 (types and parsers ~310, 14 actions 495, work 299) | 2,619 (enums and label tables ~200, `facts.ts` 483, actions 394, guide and brief 897, calendar work 402) |
| Adapter package | none | `packages/calendar` 621 |
| Page loaders | 150 | 117 |
| Views | 2,939 (`tasks-view` 688, `pops-view` 846, `components/tasks` 1,071, case card 334) | ~1,540 (`components/hearings` 1,087, case cards 450) + `app/agenda` 2,691 shared with deadlines, tasks and meetings |
| pgTAP | 294 (+454 in two later files) | 1,383 |
| TS tests | 358 | 1,065 |
| **Total** | **about 7,300** | **about 11,500 + 2,450 of tests** |
| Rows in production | 5 tasks, 2 POPs | 0 hearings, 0 reports, 0 briefs, 0 contacts, 0 calendars |

**Plumbing share (estimate, by reading each file):** in Tasks about 950 of 4,450 TypeScript lines (21%): the two types and the mapper of each shape, the per-action scaffold, the envelope mapping in the page. In Hearings about 930 of 2,619 `lib` lines (35%). On the SQL side the read functions that only build `jsonb` are about 600 of 2,150 lines in `0320` (lines 1505-2150, a whole redefinition of `case_pulse` included).

Across the app (lines matching the patterns, `lib` + `modules` + `app` + `components`, 283,217 lines): 1,640 field-mapper lines (`key: text(r.snake)`), 724 direct snake-to-camel lines, 1,298 `typeof x === "string|number|boolean|object"` lines, 1,176 snake_case property declarations in TS types, 2,347 `target_x:` argument lines, 830 `if (error` branches. With the structure around them my estimate is **18 to 22 thousand lines of read plumbing and about 12 thousand of action scaffold: roughly 11% of the app's TypeScript**. A generated type layer removes a tenth of the code, not half. The larger part of the saving is in sections 3 (one rule, one place) and 7.

## 5. Question 3: the Drizzle mirror, presence, atendimento, jobs

- **`packages/db/src/schema` (8,455 lines): not used at run time, not used by any tool, and stale.** `createDb` has no caller; `@flyee/db` is named only in `apps/web/package.json:35` and `next.config.mjs:37` (`transpilePackages`). `schema.ts` declares 141 tables; the database has 313 (`tasks`, `pops`, `funnel_cards`, `firm_sites`, `content_pieces` are absent). Its last change is commit `791bf851` of 2026-11-03; 0087 to 0399 came after. No CI step checks it. A temporary config with a local connection string is committed (`packages/db/drizzle.pull.tmp.config.js`). CLAUDE.md's "ORM: Drizzle" describes nothing that runs. Removal candidate with `drizzle-orm` and `drizzle-kit` (whether `postgres` is still needed by the scripts: not verified).
- **`packages/presence` (5,386 lines + 2,271 of tests):** the diagnosis of a firm's own public site (crawlability, robots.txt, sitemaps, PageSpeed, DNS), SSRF-guarded, ported from flyee.club's `search-presence`. Used by two files: `lib/site/site-work.ts` and `lib/site/domain-work.ts` (M7, item E). It is well built and self-contained; it is large for what uses it today (1 row in `firm_sites`, 1 in `firm_site_diagnoses`).
- **`packages/atendimento` (85 tracked files) is not a package.** No `package.json`, no importer. It is the installed `whatsapp-support` kit 1.0.0 (`kit.json`): the deployment of the Chatwoot server (its own Postgres 16, Redis, OpenWA, Caddy, a bot) plus React and Next templates that the app never imports (`modelos/react/*.tsx`, `modelos/next/lib/atendimento.ts`, 720 lines). It is infrastructure filed under `packages/`. The owner already decided its end (M7: ONE's own attendance screen replaces it); with it go `packages/chatwoot` (1,085), `lib/chatwoot` (1,452) and migrations 0223, 0229, 0238.
- **`packages/jobs` (22 lines):** an Inngest client with `functions: []`, imported by one file (`app/api/inngest/route.ts`), kept so the deploy's sync tells Inngest there is nothing to call. A dependency, a route and a deploy step for nothing. Removal candidate.

## 6. Questions 4 and 5: cohesion, hot files, dead code

**`lib/cases` (100 files, 25,023 lines) is seven domains under one name** (grouped by file prefix): the piece and its drafts 4,068; filing 3,335; the client's account, interview and statements 2,884; documents and their reading 1,891; the client's link 1,864; outcomes, fees and free justice 1,571; and only 4,779 about the case itself (list, journey, standing, pulse). It imports from 25 other `lib` folders and 19 import from it. `lib/firm` (out 18, in 21) and `lib/whatsapp` (out 17, in 15) are the other two hubs.

**The module boundary is real for routes and nominal for the library.** `lib/modules/registry.ts:4-8` says it is one of two core files that import a module; ten other core files do (`lib/cases/actions.ts:16`, `client-link-actions.ts:21`, `dossier-work.ts:21`, `rule-actions.ts:10`, `casos/[id]/load-case.ts:76-77`, `case-types.ts:44`, `admin/ai/page.tsx:18`, `lib/test-chat/actions.ts:36-40`, `trip-card.tsx`, `t/[token]/test-chat.tsx`). 95 non-test files of core `lib` name a flight, an airline, `pax_` or an agency, 37 of them in `lib/cases`. The owner's rule of 2026-12-05 (general management first) is being retrofitted over a core that was born as the passenger product.

**Files everybody edits** (commits touching each, of 369): `pt-BR.json` 238 (64% of all commits, 1 MB, 13,045 `product` keys), `AGENTS.md` 172, `docs/HISTORICO.md` 159 (897 kB), `apps/web/ARCHITECTURE.md` 141 (339 kB), `CLAUDE.md` 140, `tests/0003_two_firms_isolation.test.sql` 65, `components/product/catalog.json` 55, `lib/jobs/registry.test.ts` 39, `lib/cases/cases.ts` 37, `casos/[id]/case-types.ts` 36, `agent-work.ts` 35, `now.ts` 31. Single-file registries are where parallel sessions collide (the project's own memory notes record duplicated hunks from two commits at once).

**The giant files are symptoms of the same thing.** `agent-work.ts` (2,863 lines, 60 functions) is the whole conversation state machine in one module: interview, documents, residence, meetings, referral, recruiting (`takeVacancy:1565`), the passenger intake and alerts, with one 300-line dispatcher (`takeTurn:2501-2801`). `drafts-card.tsx` (2,136) holds a 940-line dialog component (`DraftDialog:1063-2006`) with 27 `useState`. `casos/[id]` is 26,274 lines for one screen, fed by a 1,131-line loader with 50 database calls (`load-case.ts`: 21 rpc + 29 from). 47 `.tsx` files of the logged area pass 600 lines.

**Dead files and exports** (the whole tree, textual scan; a name built in a variable would be missed):

| Area | Files with no importer | Lines |
|---|---|---|
| `lib` | 0 of 610 (2 are build entries) | 0 |
| `app` (special files apart) | 1 (`admin/billing/components/offer-preview.tsx`) | 71 |
| `components` | 28 of 221: 14 marketing archetypes (`pricing-section` 274, `bento-grid` 134, ...), 9 `data-grid/*` cells of the template, `step-celebration-dialog`, `one-work-line`, `gate-notice` | 1,811 |
| `src` root | `theme/mui-extend.ts` (325, may be a type augmentation: not verified), `hooks/use-chart-palette.ts` | 349 |
| `icons` | 333 of 883 | 23,868 |
| `packages` | 43, of which 26 in the atendimento kit, 12 `index.ts` barrels nobody imports, scripts and configs | 3,898 |

Exports in `lib`: 4,951; 818 (16.5%) are named in no other file (exported without need, or dead); 255 (5.2%) are named only by tests; 21 (0.4%) appear exactly once in the repository and are certainly dead (`formatWeek`, `entriesByDay`, `removeFirmLetterhead`, `finishClientLink`, `removeFinanceStatement`, `readTestChatCard`, ...). **Honest rate: under 1% dead, about 5% alive only for their own tests.** Deleting dead code will not shrink this application.

**Test scaffolding in production code** is small: `lib/testing` (574 lines) is imported only by tests. `lib/test-court` (581) and `lib/test-chat` (1,094) plus `app/t/[token]` (1,416) are product features (the test firm of 0220, the owner's decision), not scaffolding; they reach into `lib/whatsapp/media.ts`, `lib/cases/filing-submit-work.ts` and `components/cases/person-fields.tsx`, which is the cost to note. CLAUDE.md says the test chat "is offered no longer"; its code is all still there (the attendant's test phone of M7 may reuse it: the owner's call).

## 7. Question 6: how types flow today, and what it costs

A value leaves SQL as `jsonb_build_object(...)` (7,982 occurrences in the migrations), crosses PostgREST as JSON, arrives as `any`, and then takes one of two roads with no rule saying which:

- **Cast and trust:** 237 `data as X` casts (`tarefas/page.tsx:53`, `hearings/facts.ts:236`). A key renamed in SQL compiles and shows as an empty field.
- **Parse by hand:** 889 functions take an `unknown` parameter; 473 `as Record<string, unknown>` in 207 files; **475 local one-line coercion helpers**, 89 of them named `text`, with at least four different meanings under that one name (20 copies refuse the empty string, 25 refuse a blank one and return it untrimmed, 9 return the trimmed value, 7 accept any string, and 5 take a second argument that cuts the length). 111 files declare their own UUID regex. `zod` is a dependency of `apps/web` and no file imports it (code-facts).

What stands in for types is `scripts/check-db-refs.mjs`: it proves that every table, column, function and argument NAME used exists in the migrations. It cannot see a key inside a `jsonb` answer, a type, or nullability.

Costs that are visible in the tree and the project's own notes:
- Code: the 11% of section 4.
- Defects by drift: the 160/400 title limit above; the project's memory notes record a required AI output key that broke only CI's database job after the deploy (0294), a column that broke the case screen in production for a missing column grant (0299), a function redefined from an older copy losing a branch (0380 fixed by 0382), and a target the AI "never got" so every action was dropped (0307). Each is a shape or a copy that nothing typed.
- Silent degradation: the parsers fail soft (`?? 0`, `: null`, `filter(Boolean)`), which is right for a screen but turns a schema mismatch into a card with missing data instead of an error anyone sees.
- Round trips: joins finished in TypeScript (`firm_team` for names, a second RPC to mark rows) because the shape of the first answer was fixed in SQL history.

## 8. What to keep exactly as it is

- **`packages/rules`** (5,264 lines, 3,245 of tests, 164 importers): pure, versioned, cited by migrations. The pattern "the backend counts the day by the rule and hands it to the database" (`lib/tasks/actions.ts` header) is the right one.
- **The adapters**: each is small and proportionate (types 94 to 392 lines, fake 44 to 510, providers, contract test), and only 6 non-test app files name a `Fake*` class. This is the best-shaped part of the repository.
- **`runFirmTask`, `getVault`, `handleDelivery`, `issueFirmDocument`**: single doors to a risky thing.
- **`getMemberContext()`** as the one session read (414 call sites), `RemoteState`, the shared product components (`status-chip` 114 importers, `state-line` 108, `empty-state` 106, `side-panel` 55).
- **The sweeps declared beside their code** and claimed in the database.
- **The comments.** 15% of `lib` is prose that says why. It is the reason a ten-week tree is readable.
- **`check:db-refs` and the roundtrip tests** (34 files, 15,023 lines) until generated types replace the first.

## 9. As if starting over

**Boundaries: vertical slices per domain, in the app and in the database.** `src/domains/<name>/` holding `queries.ts` (every read), `commands.ts` (every write), `views/`, `work/` (the AI and vendor orchestration), with a lint rule that only `queries.ts` and `commands.ts` touch the database client and that a domain imports another only through its `index.ts`. Domains: firm, people, cases (the case alone), documents, pieces, filing, client-link, conversations, publications, deadlines, hearings, tasks, finance, marketing, site, admin. The passenger module is one more slice that the core reaches only through the registry, with its SQL in its own schema (`pax`), so "a firm without the module never sees it" is a property of the structure.

**Data access: typed end to end, generated.** Read functions return declared row types (`returns table (...)`, a composite type or a view) wherever the shape is flat, and `jsonb` only where it is truly a document; a codegen step (`supabase gen types`, or Kysely's from the embedded database CI already starts) writes `database.types.ts`; the client is `SupabaseClient<Database>`. One `camelize` at the boundary. Validation with a schema library (zod is already installed) only where the shape is `jsonb` or comes from outside (AI output, webhooks). The 475 helpers become one file.

**One rule, one place.** A rule that decides (forum, deadline, standing, who owns a wait) is TypeScript in `packages/rules`, computed in the backend and written to a column the lists read (`cases.holder`, `cases.holder_reason`, `cases.step_since`), recomputed by the same code after each event. The database keeps what only it can keep: isolation (RLS), constraints, the audit trigger, claims. `case_standing` and its test disappear; `/casos` reads three indexed columns instead of running 546 lines per case.

**Generated instead of written:** the database types; the enum lists and their guards (from Postgres enums or the check constraints); the label tables by convention (`t(\`hearing-kind-${kind}\`)` checked by the existing catalog script); the grants (a default per function kind instead of 4,290 hand-written grant and revoke lines); the Drizzle mirror, which is deleted.

**Conventions that cut lines:** one `action(schema, handler)` wrapper (session, firm, support-visit fence, validation, `{ok, code}` envelope, revalidation); one `useAction` hook for pending, error and notice; server components for what only shows data, client components for what a person types into; SQL functions as one repeatable file each, re-applied when changed, so a 546-line function is edited, not copied six times; one catalog file per domain and one registry file per domain instead of single files 64% of commits touch.

**Size of the same product built that way (estimate, same scope, same owner's constraints):**

| | Today | Starting over | Basis of the estimate |
|---|---|---|---|
| `lib` + `modules` | 119 k | 80 to 85 k | minus ~20 k read plumbing, ~12 k action scaffold, ~5 k duplicated rule and enum tables |
| logged-area views + components | 150 k | 115 to 125 k | form and action hooks, shared list and panel shells, generated label tables; estimate 15 to 20% |
| `packages` | 54 k | 43 k | minus the mirror (8.5 k), the kit and Inngest |
| icons | 37 k | 13 k | only the icons imported |
| **TypeScript, tests apart** | **377 k** | **about 255 to 270 k (minus 30%)** | |
| SQL migrations | 190 k | 100 to 110 k | no superseded copies (655 of 2,706 definitions), generated grants, less `jsonb` assembling; live source is 3.1 MB of a 9.8 MB history |

The product's breadth (107 pages, 313 tables, 16 domains built in ten weeks, 132 tables still empty) is the first cause of the size, and it is the owner's plan, not waste. The design above removes about a third of the lines and, more important for the owner's goal, removes the reasons one screen needs 25 to 50 round trips: shapes fixed in SQL history that TypeScript then has to complete with more calls.

## 10. Notes for the other auditors (one line each)

- Request path: `casos/[id]/load-case.ts` makes 50 database calls for one screen; the lists finish their rows with extra RPCs (`firm_team`, `firm_hearings_unwarned`).
- Browser bundle: 517 `"use client"` files hold 146,107 lines; every view of the logged area is a client component.
- Migrations: 384 functions redefined at least once, 655 superseded definitions (`discard_file` 18 times, `case_pulse` 13, `firm_today` 12).
- Residue: `lib` root holds about 4,250 lines of the previous product's billing, launch, Meta CAPI, GA4 and newsletter code; `admin/` is 17,838 lines; `components/data-grid/*` and 14 marketing archetypes have no importer.
- Security: 157 `createServiceClient()` call sites in app code; whether each is fenced by the firm was not checked here.
- Docs: `HISTORICO.md` (897 kB) and `ARCHITECTURE.md` (339 kB) are edited by 43% and 38% of commits; whether they are still read whole by anything is open.

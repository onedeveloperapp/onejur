# repo-app · verification of the design's claims about the application code

Read on 2026-12-08, work tree of C:/AppsProjects/one at HEAD 271778cd (four files of components/product and lib/content-art were modified by another session; none is cited below). Read-only: grep, sed, node scripts that only read files, read-only git. No .env file opened. Helper script: REVIEW/verify/repo-app-graph.mjs (import closure of a page's client graph).

Counting rules used: TypeScript files tracked under apps/web/src, tests (`.test.`, `/testing/`) left out unless said.

## A1 · useLiveRead, useCaseAction, refresh call sites — CORRECTED (7 views, not 9)
- `useLiveRead(` is called in 7 files, one view each: atendimento/components/inbox-view.tsx:83, casos/[id]/components/case-view.tsx:195, inicio/home-view.tsx:249, marketing/conteudo/content-view.tsx:134, marketing/funil/funnel-view.tsx:184, marketing/site/site-view.tsx:87, protocolo/filing-queue-view.tsx:143. The hook is components/product/use-live-read.ts:61.
- Other files that only name it in a comment: case-action.tsx:138, drafts-card.tsx:190, filing-card.tsx:155, use-fresh.ts:33, catalog.json. That is where a "9" or "10" can come from. The audit itself says seven (live-and-polling 2.2).
- The seven named in section 5 ("the home, the case, the attendance, the Funil, the Conteúdo, the Site, the filing queue among them") are all of them; there are no two more.
- The case's runner: `useCaseActions` (case-action.tsx:130) is the one runner; `useCaseAction(section)` (case-action.tsx:389) is each card's door to it, used in 12 card files. Substance confirmed, the name of the runner is the plural.
- Refresh call sites: home 4 (home-view.tsx:257, 335, 405, 419), case 3 (case-action.tsx:202, case-view.tsx:376, complement-account-panel.tsx:99), client's link 4 (assinar/client-sign.tsx:43, client-folder.tsx:163, 181, 191). Confirmed.

## A2 · pendingGroups and caseNow — CORRECTED (791 is the file)
- lib/firm/pending.ts is 791 lines. The function `pendingGroups` is lines 424 to 745 (322 lines); the rest are the readers, types and helpers it needs (readFirmPending, sayPending, withTeamWaits, pendingBadge, homeTiles).
- It is TypeScript run on the server: by the header through the server action `readPendingCenter` (lib/firm/pending-actions.ts:91) and by the home (inicio/page.tsx). Confirmed.
- `caseNow` (lib/cases/now.ts:391, file of 1,611 lines) has one non-test caller outside its file: `caseFacts` in casos/[id]/case-facts.ts:56, fed by `ReadyCase`, the whole answer of `loadCase`. Confirmed. To add: `caseFacts` is called in the client component case-view.tsx:159 (useMemo), so today caseNow runs in the browser on the loader's answer, not on the server.

## A3 · embedded-db.ts max: 1 — CONFIRMED
apps/web/src/lib/testing/embedded-db.ts:37 `postgres(DB_URL, { max: 1, prepare: false, ... })`.

## A4 · 164 of 174 MUI component files are client — CONFIRMED (by that method)
@mui/material 9.1.2 installed. Files named with a capital at depth 2 of the package (`X/Y.js`): 174, of which 164 start with 'use client'. The 10 that do not: InitColorSchemeScript, Modal/ModalManager, six `*.types.js` stubs, types/OverridableComponentAugmentation, utils/PolymorphicComponent. Counting only `Name/Name.js`: 136 of 137 (only InitColorSchemeScript is not client). The claim holds and is, if anything, understated.

## A5 · route table — CONFIRMED
route-table.txt: /numeros 28.7 kB / 270 kB (line 99); /settings/escritorio 218 B / 669 kB (line 123); /inicio 22.2 / 772 (90); /casos/[id] 154 / 758 (73); /c/[token] 41 / 469 (69); /[locale] 7.88 / 201 (3). Shared by all 103 kB.
Median of the 17 routes in measured-extra (270, 281, 368, 542, 545, 578, 585, 608, 615, 640, 646, 668, 689, 711, 745, 758, 772): the 9th is 615. Confirmed.
Two notes (see X1, X2): the 17 are a selection; and "218 B of its own" is a page whose view is shared with another route.

## A6 · catalog — CONFIRMED
packages/content/messages/pt-BR.json: 13,045 keys in `product` (all strings, flat), 141 distinct first segments (split on "-"); 13,633 leaves in all. Minified 996,134 B (product 956,976 B), gzip 249,971 B; on disk 1,077,962 B. The root layout hands all of it to NextIntlClientProvider (app/layout.tsx:112, 152; i18n/request.ts loads the whole file).
Notes for the build script: 16 segments hold one key each (camelCase leftovers such as checklistDismiss, wizardStep, back, continue); the keys written as literals in app/c are 345, of which 336 start with `client`, 6 `prefill`, 3 `residence`, but the shared components the client's link renders (components/cases, components/product) and keys built at run time are not in that count.

## A7 · /c/[token] 99 client files and 16,464 lines — CORRECTED (not reproduced to the unit)
My import walk from app/c/[token]/page.tsx (static and dynamic imports, type-only imports left out, "use server" files left out): 134 files in the client graph, 20,120 lines (94 files and 19,696 lines without the 40 icon components). Without comments and blank lines: 15,991 lines (15,654 without icons). Only 47 of the 134 carry "use client"; the rest are plain modules pulled in (packages/knowledge/src/citations.ts 1,225 lines, lib/cases/cases.ts 1,072, lib/whatsapp/conversations.ts 796, and 15 files of modules/direito-do-passageiro through lib/modules/registry.ts). The order of magnitude holds; the audit's method was not stated, so 99 and 16,464 are not confirmed as written. The folder app/c/[token] itself is 21 files.

## A8 · the only global stop for an enrolled person at AAL1 — CONFIRMED, with what it rests on
- The redirect: apps/web/src/middleware.ts:267 (`if (user && needsMfa && !isPublic(pathname))` → /auth/two-factor). `needsMfa` is computed in packages/auth/src/middleware.ts:66-70 (`currentLevel === "aal1" && nextLevel === "aal2"`).
- Dashboard layout: (dashboard)/layout.tsx:44 calls resolveGate (lib/firm/gate.ts:46-57), which asks only whether a factor is ENROLLED (`nextLevel === "aal2"`) and, if none, whether the role requires one (`second_factor_required`). It never reads currentLevel: an enrolled person at AAL1 passes it. No second check there.
- Database: `is_aal2()` / `require_aal2()` (0000_init.sql:262, 273) are called inside particular functions (61 migration files name them). No policy uses them and no restrictive policy exists (grep "restrictive": none), so reads and most writes accept an AAL1 token. Not a global stop.
- About 15 loaders read the level to draw a "challenge" state on one screen (aprovacoes/page.tsx:110, load-case.ts:468, load-finance.ts:105 ...): per screen, not a stop.
- So the sentence is true. What it rests on today (X3): the stop is skipped when the cookie `one-impersonating` is present (packages/auth/src/middleware.ts:37, 67: `if (user && !impersonating)`), and `nextLevel` is read by auth-js 2.110.0 from the `user.factors` of the session cookie, which is not signed (GoTrueClient.js:4890-4911, no network call).

## A9 · getMemberContext — CORRECTED (414 call sites; five round trips confirmed)
- `getMemberContext(` appears 414 times in 145 non-test files of apps/web/src, all as `await getMemberContext()`; the same 414 at commit 087585af (2026-12-07). 410 is not reproduced.
- The five round trips (lib/member/context.ts:83-109), in 3 hops: (1) `supabase.auth.getUser()`, a GET to the auth server; then in parallel (2) `memberships` with `organizations(name, firm_modules(module_key))`, (3) `profiles`, (4) `product_modules`; then alone (5) the RPC `org_entitlements` for a member of a firm, or `my_partner` for somebody in no firm. One auth call and four database calls. Memoized per request only (React `cache`).
- The "2 auth calls + 5 database round trips before a page reads" of section 5 is this plus the middleware's getUser (packages/auth/src/middleware.ts:56) and the layout's `firm_finance_access` ((dashboard)/layout.tsx:73, lib/finance/read.ts:24). Confirmed. The two `getAuthenticatorAssuranceLevel` calls (middleware, gate) are local in the installed auth-js.

## A10 · the task's note — CONFIRMED
lib/tasks/actions.ts:67 `String(input.notes).slice(0, 5000)`; 0320_tasks.sql:219 `tasks_notes_check ... char_length(notes) <= 4000` and `save_task` (0320:1084, its only definition) answers `invalid_data`, field `notes`, above 4,000. Same defect on the title (X4): actions.ts:66 cuts at 400, save_task (0320:1081) refuses outside 2 to 160.

## A11 · /casos reads the airlines for every firm — CONFIRMED
casos/load-cases.ts:62 `supabase.from("airlines").select("iata, name")...` inside the Promise.all, not under `current`; and line 69 answers `{ kind: "error" }` for the whole list when that read fails.

## A12 · 12 operator-console components write audit events from the browser — CONFIRMED
"use client" components under (dashboard)/admin that call `recordAudit(` with the browser client (`@flyee/auth/client`): ai-prices-admin (1 call), announcements-admin (2), coupons-admin (1), modules-admin (1), plans-admin (1), subscriptions-admin (1), blog-comments-admin (1), blog-posts-admin (3), help-articles-admin (3), help-categories-admin (2), site-admin (2), support-admin (1): 12 components, 19 call sites. `recordAudit` (lib/audit.ts:11-34) calls `auth.getUser()` and then `logAuditEvent`, a direct insert into `audit_events` (packages/audit/src, line 29). In all: 38 `recordAudit(` calls in 23 files.

## A13 · the counts — CONFIRMED (one drift of 2)
With the audit's own regexes over the tracked files today:
- `.rpc("` 1,198 + `.from("` 771 = 1,969 call sites in 415 files (the audit: 1,198 + 769 = 1,967; two `.from(` were added since).
- Files with any `.rpc(` or `.from("`: 421.
- Core files (non-test, outside `src/modules`, outside the route groups named `(direito-do-passageiro)`, registry.ts and jobs.ts apart) that import `@/modules/`: 10: admin/ai/page.tsx, casos/[id]/case-types.ts, casos/[id]/components/trip-card.tsx, casos/[id]/load-case.ts, app/t/[token]/test-chat.tsx, lib/cases/actions.ts, lib/cases/client-link-actions.ts, lib/cases/dossier-work.ts, lib/cases/rule-actions.ts, lib/test-chat/actions.ts. (Three test files more.)
- Server actions: 625 exported async functions in 127 "use server" files (20,951 lines).
- Reads among them: 98 by the name's first word (read, load, get, list, fetch, search, find, look, check, count, preview): a name count, not a reading of each body (`lookAtCaseNow`, for one, asks ONE to look, which writes).
- `router.refresh()`: 156 in 84 files. `revalidatePath(`: 210 in 80 files (11 with "layout").

## A14 · the case loader and the case's files — CONFIRMED, two precisions
casos/[id]/load-case.ts: 1,130 lines; 21 `.rpc(` + 29 `.from(` = 50 database call sites written in it. `loadCase` itself has one caller (casos/[id]/page.tsx:8): "50 call sites" are its reads, not its callers. The folder casos/[id] holds 73 files, 14 of them tests: 59 source files.

## A15 · streaming sites and Gemini — CORRECTED on the count (13), CONFIRMED on Gemini
- `runFirmTask(` awaited inside a person's own request: 13 sites. Nine in server-action files (finance/document-actions.ts 3, whatsapp/attendance-actions.ts 1, team/payroll-actions.ts 1, team/actions.ts 1, tasks/pop-document-actions.ts 1, home/summary-actions.ts 1, cases/fees-actions.ts 1); the client's link upload (`readLinkUpload`, document-prefill-work.ts:62, from client-link-actions.ts:182); the firm's own prefill from a stored file (`readStoredFile`, document-prefill-work.ts:96, from prefill-actions.ts:45); the test phone (attendant-test-work.ts:96, 220, from attendant-actions.ts:163, 178). The audit's twelve leaves out `readStoredFile`. Apart: the operator's test in admin/ai/actions.ts and the extension's screen readings (court-robot/planner.ts).
- Every one of them is `generateStructured` (a JSON answer read whole). `streamChat` has one caller, the account health check (lib/ai/health.ts:96). "Streamed text" there means a change of the answer's shape, not a switch.
- Gemini: task `caso.relato.transcricao`, version 1 seeded in 0026_statements.sql:786 as `'gemini', 'gemini-3.6-flash'`; 0367_general_task_texts.sql:187-199 adds the general text as a new version copying `v.provider, v.model` of the active one, so it is Gemini too. No other insert names 'gemini', 'openai' or 'openrouter'.
- packages/ai holds a Gemini provider (src/providers/gemini.ts, which takes audio), beside anthropic.ts, openai.ts, openrouter.ts.
- Keys the code reads: ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY (packages/ai/src/index.ts:11-14 and each provider). A provider without its key ends the run as `provider_not_configured` (packages/ai/src/runs.ts:176), no fallback. What Production holds was not read.

## A16 · the hook's cadence — CORRECTED
lib/cases/pulse.ts:39-63: failed 60 s; else 1.5 s for the 30 s after the person's action; else 2 s while `busy`; else 4 s until 120 s after the action; else 20 s. Timer never asks while the tab is hidden; an ask at once on `visibilitychange` and on `focus`; an answer not come in 8 s counts as failed (use-live-read.ts:15).
- The design leaves out the 4 s tier (30 s to 120 s after an action).
- "Bounded" holds for the action window only. `busy` has no bound: the attendance passes `busy: true` always (inbox-view.tsx:86), so it asks every 2 s for as long as the tab is visible, and every 30 s while hidden when browser notices are on without push (inbox-view.tsx:43, 153-163).
- The pulses go from the browser straight to the database API: the seven readers (lib/cases/pulse-read.ts, lib/whatsapp/pulse-read.ts, lib/filing-ways/pulse-read.ts, lib/funnel/pulse-read.ts, lib/marketing/content-pulse-read.ts, lib/site/site-pulse-read.ts) call `createClient()` of `@flyee/auth/client` and `.rpc(...)`; none is a server action. Confirmed. What follows a changed mark is `router.refresh()`, which does go through the app's host.

## A17 · the header's pending center — CONFIRMED
- components/layout/pending/pending-center.tsx: reads at mount and at every change of `pathname` (lines 110-113), every 60 s while visible (44, 120), when the tab becomes visible (119), and when the drawer opens (132-133). No in-flight guard.
- Through a server action: `readPendingCenter` (lib/firm/pending-actions.ts:35, "use server").
- One read: `getMemberContext` (1 auth call + 4 database calls), then one Promise.all of 12 entries that makes 13 PostgREST requests at least (10 RPCs: firm_today, firm_pending, firm_filing_attention, firm_publication_acks, firm_finance_attention, firm_outcome_attention, firm_djen_outage, my_task_attention, firm_team_waits, firm_team_attention; 2 selects of `approvals` and up to 4 more when decisions wait, lib/ai/decisions-read.ts; 1 select of `psc_providers`, lib/cases/filing-facts.ts:482), plus `platform_settings` at most once per five minutes per server instance (lib/jobs/while-used.ts), plus the middleware's auth call. So 17 to 22 database requests and 2 auth calls per read: "about 20" holds.
- It can hold a save: next 15.5.18, dist/client/components/app-router-instance.js:122-152: a server action dispatched while another is pending is put at the end of the queue and started when the one before ends; a navigation discards the pending action and marks the queue for a refresh.
- On the home the ten attention functions run twice per view: by the page (inicio/page.tsx:152-231) and by the header.

## A18 · packages/auth — CONFIRMED
- packages/auth/src/middleware.ts:54-56 `await supabase.auth.getUser()`; packages/auth/src/server.ts:47-52, the `getUser()` helper, the call at line 51. (getMemberContext does not use that helper: it calls `supabase.auth.getUser()` itself, lib/member/context.ts:87-90. In all `auth.getUser()` is written 39 times in 36 files, among them the bell, notifications.tsx:92, and recordAudit.)
- What the middleware does with it: `updateSession` picks the cookie by the marker `one-impersonating` (37-40), lets the client refresh the session cookies into the response (41-50), answers `user`, `needsMfa` (66-70, skipped in a support visit) and `impersonating`. apps/web/src/middleware.ts then: a support visit with no user or no marker is sent to the exit, an expired marker ends it, `/settings/security` and `/admin` are closed to it (217-251); a public page gets next-intl's answer with the refreshed cookies copied (253-263); needsMfa sends to /auth/two-factor (267); a signed-in person leaves sign-in and sign-up (274); nobody signed in goes to sign-in (279).
- "AAL1 by construction": the code's own words (packages/auth/src/middleware.ts:61-65). The session is minted by `auth.admin.generateLink({ type: "magiclink" })` and `verifyOtp` (lib/impersonation-actions.ts:107-120), after the operator's own session is checked at AAL2 (line 66-67). That such a session's token says aal1 was not read on a real token.

## A19 · component={Link} from server components — the count is given; the Next 16 behaviour is UNVERIFIABLE here
Files with no "use client" that pass a Link to an MUI component: 10 files, 20 sites.
- Rendered on the server today: 5 files, 13 sites: app/assinatura/page.tsx (5, `component={Link}` of next/link: 89, 120, 178, 236, 252), app/[locale]/(marketing)/page.tsx:505 (1), components/marketing/hero.tsx (3: 107, 121, 135), feature-row.tsx:108 (1), showcase.tsx (3: 211, 224, 238), the last four with `LinkComponent={Link}` of components/marketing/locale-link.tsx.
- Server-style but imported by no page today: bento-grid.tsx:123, feature-grid.tsx:109 (catalog only).
- No directive but imported only by client files, so client today: components/layout/menu/primary-item.tsx (88, 108), secondary-item.tsx (94, 157), settings/components/settings-menu.tsx:64.
In every case the thing passed is itself a client component (`next/link` starts with 'use client'; locale-link.tsx line 1), which React 19 and Next 15.5.18 accept as a prop today (the build passes). Whether Next 16 refuses it is a statement of the MUI page quoted in platform-facts-runtime 4.1; nothing in the repository settles it. A build of these five files on Next 16 does.

## A20 · the white overlay and the mount gate — CONFIRMED
- Overlay: `<div id="initial-loader">` in app/layout.tsx:134-142, styled by public/initial-loader.css (fixed, full screen, `#fff`, z-index 9999; the spinner's CSS is commented out), hidden by public/initial-loader.js (readyState complete + 300 ms, or 5 s) and by components/layout/containers/initial-loader-guard.tsx at React's mount (opacity 0, then display none after 500 ms). Shown on every request that is not a public page nor under /c/ (app/layout.tsx:117, lib/public-page-request.ts): the logged area, /auth, /assinatura, /t, /vaga, /acordo, /convite, /parceria, /verificar.
- Mount gate: components/layout/containers/content-wrapper.tsx:13-21 returns null until its effect runs, and it wraps every page of the logged area (components/layout/dashboard-shell.tsx:58). So no page content, and no loading skeleton, is in the server's HTML of the logged area. The same pattern in header.tsx:64-90 (a stub header), background-wrapper.tsx:8-16 (null), layout-context.tsx:13-52 (default menu state).

## A21 · the composer loses its text — CONFIRMED
atendimento/components/composer.tsx:265 `const [text, setText] = useState("")`, no draft kept anywhere (no storage, no lifted state). The composer is inside `Thread` (thread.tsx:659-660, `key={conversation.id}`), drawn only while the screen's state is ready; a refresh that answers `kind: "error"` (atendimento/page.tsx:139, 162, 211, 245) replaces it by an alert (inbox-view.tsx:257-268) and the text is gone. The same key drops the text when the person opens another conversation. The screen refreshes on every changed mark, asked every 2 s.

## A22 · the AI layer — CONFIRMED
- No `cache_control` in packages/ai/src nor apps/web/src (the request is `system: config.systemPrompt` as a string, anthropic.ts:109, 141). No batch call anywhere in packages/ai.
- `client.messages.stream` is used at packages/ai/src/providers/anthropic.ts:106 (streamChat) and :149 (a long structured answer, read whole with finalMessage).
- `input_hash`: written by start_ai_run (run-store.ts:71; 0367_general_task_texts.sql:627-631, the latest definition) and read nowhere: in the migrations it appears only as the column, its check and that insert; in the code only where it is computed and sent.
- Round trips: the executor makes exactly two (`start_ai_run`, run-store.ts:68; `finish_ai_run`, :89). With the caller's claim, its read of the work, its `record_*` and often an `apply_*`, 4 to 6: seen in lib/cases/documents-work.ts (claim_case_documents :60, case_document_to_process :88, runFirmTask :183, apply_unattended_document_check :202, record_document_processed :98) and lib/publications/triage-work.ts (:58, :159, :201, :171).
- `start_ai_run` already answers `existing` by an idempotency key (run-store.ts:79-81), not by content.

## A23 · the hook's two small defects — CONFIRMED
- use-live-read.ts:87 `useState(stamp ? Date.now() : null)` and :96 set `checkedAt` to now whenever the hook mounts or gets a stamp, whatever the age of the drawing; the first ask comes after `pulseDelay` (20 s idle).
- case-view.tsx:195-201: the read keeps `answer.pulse.stamp` only; `advance` (running, due, waitingSince, checkedAt; lib/cases/pulse.ts:5-8) is dropped, and `busy` comes from the last server drawing (`facts?.now.working`, :204).

## Added

### X1 · The 615 kB median is over a selection that leans heavy
route-table.txt has 53 routes of a firm's logged area with a page of their own (the three 104 kB stubs /atendimento/painel, /settings/team and /marketing/site/previa left out; /admin and /parceiro apart). Their median first load is 493 kB, not 615. The 17 of measured-extra leave out, among others, /financeiro/* (319 to 420), /marketing/* (274 to 533), /equipe (437), /pessoas (374), /biblioteca (373), /tarefas/pops (335). The design says which 17 it uses, so the sentence is true; but decision 9's line "still above 450 kB brings the UI rebuild forward" is a different test on 17 routes (615 today) than on all of them (493 today).

### X2 · "/settings/escritorio 218 B of its own"
app/(dashboard)/settings/escritorio/page.tsx renders `TeamView` (../team/components/team-view), which /settings/atuacao (also 218 B / 669 kB) renders too: the view sits in a chunk two routes share, so Next prints almost nothing as the page's own. The 669 kB are attributable (that view and what it imports). The inference from /numeros (270 kB in all, so the shell is at most about 241 kB) stands.

### X3 · The second-factor stop already depends on cookies a client sets
(a) packages/auth/src/middleware.ts:37 and 67: the presence of the cookie `one-impersonating` skips the AAL check, and makes every client read the session from the parallel cookie `sb-<ref>-imp-auth-token`. Both are plain cookies the browser can write (packages/auth/src/config.ts:19-23 says the marker "carries no authority"). An AAL1 session copied into the parallel cookie with a marker `<anything>.<future time>` passes apps/web/src/middleware.ts:217-251 (only /settings/security and /admin are closed) and is never sent to /auth/two-factor. The database does not take it for a support visit (`is_impersonated()` reads the session id), so it acts as an ordinary AAL1 session: everything `require_aal2()` does not guard. Read from the code, not exercised.
(b) `nextLevel` ("has a verified factor") is not a claim of the token (auth-js types.d.ts:1622-1657: aal, amr, session_id, no factor list). auth-js 2.110.0 answers it from `session.user.factors` of the cookie (GoTrueClient.js:4890-4911). After the move to `getClaims`, `aal` comes verified from the token, but "is enrolled" still comes from the unsigned cookie unless it is read elsewhere (`my_viewer()` could answer it from auth.mfa_factors).
Item 0.9's "the support flag from is_impersonated()" answers (a) if the middleware's own AAL exemption uses that flag and not the cookie; nothing in the design answers (b). Both belong in the 0.9 test matrix. Neither is a new hole in the data fence: an AAL1 token reads through PostgREST directly today.

### X4 · A second limit that disagrees, beside the note
lib/tasks/actions.ts:66 cuts a task's title at 400 characters; `save_task` (0320_tasks.sql:1081) refuses a title outside 2 to 160. A title of 161 to 400 characters passes the action and is refused by SQL. Item 0.10 ("the note limit, one source") should take the title with it.

### X5 · Section 5, Engineering (outside my sections, checked in passing)
`git config --get core.autocrlf` answers `true`; no `.gitattributes` is tracked. Confirmed.

### X6 · Other statements of my sections, confirmed
- 288 of 407 `.tsx` under app/(dashboard) start with "use client" (decision 5, "288 client files").
- `staleTimes` is not set in next.config.mjs (Next 15's default for dynamic pages is 0).
- One root layout today (app/layout.tsx), six layout files in all; the only error boundary of the app is app/(dashboard)/error.tsx; app/c has no error.tsx and no loading.tsx (item 0.6).
- `readClientTasks` (lib/cases/client-link.ts:263) calls 14 `client_link_*` functions with the token and turns a failed read into an empty list (signatures, terms, statements, course: `?? []`; piece facts, judgments, publication news: `error ? [] : ...`).
- The home answers `{ kind: "error" }` for the whole screen when firm_today cannot be read (inicio/page.tsx:263-264).
- `sweepWhileUsed()` is called from the header's read (pending-actions.ts:41) and from the layout ((dashboard)/layout.tsx:54).
- The bell calls the auth server at each refresh (notifications.tsx:92).

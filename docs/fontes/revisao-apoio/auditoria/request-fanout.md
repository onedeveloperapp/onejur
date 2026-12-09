# Request path: round trips per screen (dimension `request-fanout`)

Read-only review of `C:/AppsProjects/one` as it is on disk on 2026-12-08. Counts of round trips come from reading the loaders and from a static walk of each page's call graph (every `.rpc(` and `.from("…")` reachable from the page's default export through server-side helpers; client components excluded). The static walk is an upper bound where a read is conditional; where I read the loader line by line I give a range. Database times and call counts are from `db/rpc_calls.json` (statistics since 2026-10-21). Nothing was run against the database.

A "round trip" (RT) is one HTTPS request from the Vercel function in São Paulo to Supabase in Virginia (PostgREST or the auth server): 120 to 220 ms measured, 150 ms used below. A "hop" is one step of a sequential chain: the latency floor of a screen is hops x RTT, whatever the database does.

## 1. What every request pays before the page reads anything

| Step | File | Calls | Sequential? |
|---|---|---|---|
| Middleware | `apps/web/src/middleware.ts:126` -> `packages/auth/src/middleware.ts:55-57` | `auth.getUser()`: 1 RT to the auth server. `mfa.getAuthenticatorAssuranceLevel()` (line 69) is local in auth-js 2.110 (reads the cookie's JWT) | hop 1 |
| Context | `apps/web/src/lib/member/context.ts:85-87` | `auth.getUser()` again: 1 RT | hop 2 |
| Context | `context.ts:90-104` | `memberships` (+`organizations`, `firm_modules` embedded), `profiles`, `product_modules`: 3 RT in parallel | hop 3 |
| Context | `context.ts:109` | `org_entitlements`: 1 RT, awaited alone | hop 4 |
| Layout gate | `lib/firm/gate.ts:51-56` | AAL local; `second_factor_required` only for an account with no factor: 0 or 1 RT | hop 5 (sometimes) |
| Layout | `app/(dashboard)/layout.tsx:73` -> `lib/finance/read.ts:24` | `firm_finance_access`: 1 RT | hop 5 or 6 |

So a full page load spends **7 RT (8 with no second factor) in 5 to 6 sequential hops before the shell can send its first byte: 750 to 900 ms of pure network at 150 ms, 10 to 12 ms in-region.** The page's own reads start after hop 4 (layout and page share the context through React `cache`).

`getMemberContext` is wrapped in React `cache` (`context.ts:82`): one resolution per request, shared by layout, page and helpers. That is the only request memoization in the app besides `getLaunchStage` (`lib/launch.ts:19`). **Nothing is cached across requests**: no `unstable_cache`, no `revalidateTag`, no `"use cache"`, no in-process TTL, no `staleTimes` in `next.config.mjs` (grep over `apps/web/src`: only `sitemap.ts` has `revalidate`).

## 2. Round trips per screen (one page view, firm member with a second factor)

Fixed = 7 RT / 4 hops before the page reads. "Own" = the page loader. Floors: hops x 150 ms (today) and x 2 ms (in-region).

| Screen | Own RT | Total RT (full load) | Hops (total) | Floor today | Floor in-region | Shape |
|---|---|---|---|---|---|---|
| `/inicio` (manager) | 29 to 33 | 36 to 40 | 6 to 7 | 0.9 to 1.05 s | 12 to 14 ms | `firm_pulse` alone, then 28 in one `Promise.all` (`inicio/page.tsx:122-232`), `approvals` x2 then up to 4 more (`lib/ai/decisions-read.ts:50,82`) |
| `/casos/[id]` | about 100 to 120 | about 107 to 127 | 13 to 15 | 1.95 to 2.25 s | 26 to 30 ms | `case_pulse`, then `cases`, then a wave of about 57, then a wave of about 40, then `proposalsFor` (`casos/[id]/load-case.ts:207-660`); helpers chain 3 to 4 waves inside each wave |
| `/casos` | 7 to 8 | 14 to 15 | 5 | 750 ms | 10 ms | one wave (`casos/load-cases.ts:51-67`) |
| `/atendimento` (list) | 15 to 20 | 22 to 27 | 6 | 900 ms | 12 ms | pulse, then a wave (`atendimento/page.tsx:126-138`) |
| `/atendimento?c=` | up to 38 | up to 45 | 8 to 9 | 1.2 to 1.35 s | 16 to 18 ms | + a wave of 7 and a wave of about 8 (`page.tsx:169-228`) |
| `/publicacoes` | up to 21 | up to 28 | 6 to 7 | 0.9 to 1.05 s | 12 to 14 ms | wave, then per-page lookups (`lib/publications/facts.ts:335`) |
| `/prazos` | 8 to 13 | 15 to 20 | 6 to 7 | 0.9 to 1.05 s | 12 to 14 ms | wave, `casesInModule`, `proposalsFor` in a row (`prazos/page.tsx:33-55`) |
| `/agenda` | 8 to 10 | 15 to 17 | 5 to 6 | 750 to 900 ms | 10 to 12 ms | one wave |
| `/financeiro` and its 5 sub-pages | up to 21 | up to 28 | 8 to 11 | 1.2 to 1.65 s | 16 to 22 ms | `firm_finance_access` (3rd time), wave of 9, then 4 to 5 awaits in a row (`financeiro/load-finance.ts:102-215`) |
| `/protocolo` | up to 26 | up to 33 | 7+ | 1.05 s+ | 14 ms | `filing_pulse`, queue, batches in a row (`protocolo/page.tsx:25-37`) |
| `/biblioteca` | 10 to 28 | 17 to 35 | 7 | 1.05 s | 14 ms | wave of 6, wave of 2, imports (`lib/library/facts.ts:582-620`) |
| `/aprovacoes` | 5 to 7 | 12 to 14 | 6 to 8 | 0.9 to 1.2 s | 12 to 16 ms | 4 awaits in a row |
| `/controladoria` | 7 | 14 | 5 to 6 | 750 to 900 ms | 10 to 12 ms | `firm_case_stock` twice |
| `/marketing/funil` | 6 to 7 | 13 to 14 | 6 | 900 ms | 12 ms | pulse, then 5 |
| `/marketing/site` / `conteudo` | 12 / 6 | 19 / 13 | 5 to 6 | 750 to 900 ms | 10 to 12 ms | |
| `/numeros`, `/pessoas`, `/tarefas`, `/marketing/retomadas`, `/resultados`, `/radar`, `/trabalho-do-one` | 1 to 3 | 8 to 10 | 5 | 750 ms | 10 ms | **one or two functions that return the screen** |
| settings (`regras` 7, `connections` 9, `autonomia` 5, others 0 to 4) | 0 to 9 | 7 to 16 | 4 to 5 | 600 to 750 ms | 8 to 10 ms | several read from the browser instead |
| `/c/[token]` (passenger, no session) | 19 | 19 | 5 | 750 ms | 10 ms | `client_link_open`, then 14 `client_link_*` in parallel, then brand -> `files` (service role) -> signed URL in a row (`lib/cases/client-link.ts:98,301-316`, `lib/cases/client-brand.ts:25-43`) |

Then, on every screen of the logged area, the header adds its own (section 3): **+20 RT** per page view through a server action, and the browser chrome adds about 11 more on a full load (section 5).

So one view of the home is about **36 + 20 + 11 = 67 requests to Virginia**, and one view of a case about **170**. PostgREST's pool is 10 connections: a single case view queues ten-deep by design, and two people opening cases at once explain `pgrst_db_pool_timeouts_total` on any host size.

## 3. Finding: the header's "pending center" is the largest single consumer of the request path

`components/layout/pending/pending-center.tsx:111-124` calls the server action `readPendingCenter` on **every change of pathname, every 60 s while the tab is visible, and on every return to the tab**. The action (`lib/firm/pending-actions.ts:36-78`) costs:

- middleware `getUser` (a server action is a POST through the matcher): 1 RT
- `getMemberContext`: 5 RT in 3 hops
- 12 reads in parallel, 14 to 18 RT: `firm_today` (452 ms mean), `firm_pending` (352), `firm_filing_attention` (465), `firm_finance_attention` (470), `firm_publication_acks` (197), `firm_outcome_attention` (231), `firm_djen_outage` (129), `my_task_attention` (656), `firm_team_waits` (677), `firm_team_attention` (647), `approvals` x2 (+ up to 4), `psc_providers`

Evidence that this, not the home, drives the numbers: `firm_today` was called 8,619 times and `firm_pending` 8,549, while `firm_setup_facts`, which every home view calls, was called 903 times: **at least 89% of the `firm_today` calls come from the header.** The ten attention functions above sum **15,965 s of the 36,791 s the role `authenticated` spent in the database since October: 43%.** About 2.9 s of database CPU per poll by the means, on a host with one shared core, every minute per open tab.

Three more costs of the same design:
- On `/inicio` the page and the center read the same 12 things twice within the same second (`inicio/page.tsx:152-226` and `pending-actions.ts:45-76`).
- Next.js runs a tab's server actions one at a time. A poll that takes seconds sits in front of whatever the person clicks next ("Salvar" waits for the center). Reads should not be server actions.
- Each poll resolves the whole member context again (5 RT) to learn a firm id it already has.

This is a design problem at any host size.

## 4. Finding: the case screen is about 100 to 120 round trips, with duplicates and N+1

`casos/[id]/load-case.ts` (1,131 lines, 21 `.rpc` + 29 `.from` in the file, more in 18 helpers). Read line by line:

- 2 sequential reads first (`case_pulse` 372 ms mean at :207, `cases` at :211).
- Main wave (:264-401): 29 direct reads + `loadRuleFacts` (`lib/cases/rule-facts.ts:103-175`, 10 to 11 reads in 3 hops) + `loadStatementFacts` (`statement-facts.ts:140-255`, 7 to 9 in 3 hops) + `loadCaseFilings` (`filing-facts.ts:499-605`, 4 waves, the last one **one `case_type_filing_of` per filing**).
- Second wave (:420-561): `loadCasePieces` (`draft-facts.ts:247-359`, 4 waves, **one `case_draft_versions` read and one `case_draft_sources` RPC per draft**), flights, course, tasks, meetings, and 18 more reads among them `caseDeadlines` (4 RT), `caseHearings` (5 to 6 RT), publications (2 + up to 7).
- Then `proposalsFor` alone (:658).

Duplicates inside this one request (static walk, confirmed by reading):

| Read | Times | Where | Mean ms |
|---|---|---|---|
| `firm_team` | 5 | `load-case.ts:316`, `deadlines/facts.ts:186`, `hearings/facts.ts:147` (twice: `caseHearings` and `colleagues`), `publications/facts.ts` `teamOf` | 174 |
| `firm_hearings` | 4 | `hearings/facts.ts:291-295`, one call per tab of the card | 266 |
| `firm_deadlines` | 2 | `deadlines/facts.ts:369-370` | 375 |
| `platform_settings` | 4 | keys `cases`, `small_claims`+`tema_1417`, `complaints`, `drafts` | 3 |
| `cases` (same row) | 2 to 4 | `load-case.ts:211`, `rule-facts.ts:103`, lookups by id | 7 |
| `case_parties` | 3 | `load-case.ts:266`, `rule-facts.ts:116`, `statement-facts.ts:157` | 14 |
| `courts` | 2 | `load-case.ts:318`, `hearings/facts.ts` `courtZones` | 7 |
| `court_systems`, `flight_segments`, `psc_providers`, `firm_finance_access` (layout + :376) | 2 each | | |

Sixteen of these calls alone (`case_notices` 1,039 ms, `case_document_needs` 689, `firm_hearings` x4, `firm_deadlines` x2, `firm_team` x5, `case_free_justice` 439, `case_links_owed` 337, `case_pulse` 372) add up to **about 5.6 s of database time per case view** by their recorded means. `firm_team` was called 7,382 times (1,284 s) and `firm_hearings` 5,265 times (1,398 s) for a database with 5 users and no hearing.

The file's own comments show the team already fought this: ":419 these five reads waited one for the other, and every drawing of the case paid them in a row (the audit of 2026-11-25)". The fix then was to parallelize; the count stayed.

Every `router.refresh()` of the case (the pulse changing while ONE works, asked every 1.5 to 2 s) and every server action that revalidates it pays the whole of it again.

## 5. Other findings

**F-a. The session is checked over the network twice per request, with no timeout.** Middleware `getUser` (1 RT) then context `getUser` (1 RT): 300 ms of floor and two calls to an auth server that shares the 426 MB host. `auth-js` gives the fetch no deadline (`GoTrueClient._getUser`), and the middleware has none either, so when the auth server stalls the middleware hangs until Vercel answers `504 MIDDLEWARE_INVOCATION_TIMEOUT`, for every route the matcher lets through. When the auth call *fails* instead (a retryable fetch error is an `AuthError`, returned as `user: null`), `middleware.ts:284-288` redirects a signed-in person to `/auth/sign-in`: an outage looks like a logout. `getClaims` (local JWT verification) is used nowhere (grep: 0).

**F-b. What the matcher lets through** (`middleware.ts:290-297`): everything but `_next/static`, `_next/image`, a few public folders and files ending in svg/png/jpg/gif/webp/ico/css/js/webmanifest. So the auth round trip is paid by every page, every RSC navigation, **every server action**, every `<Link>` prefetch, every route handler and `/api/*` call that carries the cookie, `robots.txt`, `sitemap.xml`, and the public site for a visitor who is signed in. A request with no session cookie costs no network (auth-js answers locally), so passengers on `/c/` and webhooks are safe. The menu disables prefetch on purpose (`components/layout/menu/primary-item.tsx:110`, "a prefetch of every item would only cost a read of the session each"); the other 112 files that import `next/link` in the logged area do not (not measured how many prefetches a screen fires).

**F-c. `org_entitlements` is paid by every request and used by one file.** 18,707 calls, 112 ms mean, 2,098 s; awaited alone as hop 4 (`context.ts:109`). `context.entitlements` is read in exactly one server file (`settings/team/load-team.ts:318`, the seat ceiling). The menu's plan chip asks for it again from the browser (`hooks/use-entitlements.ts:26` through `components/layout/menu/plan-indicator.tsx:29-30`). The function reads plans, grants and the subscription (migration `0202_one_billing.sql`): its answer changes on a billing event, not per request.

**F-d. Reference data is read per view.** `product_modules` 14,691 reads (3 rows), `platform_settings` 8,688 as `authenticated` (42 `.from("platform_settings")` call sites), `psc_providers` 7,055 (8 rows), `courts` 3,012 (57 rows), `court_systems` 2,614 (90 rows), `airlines` 1,634 (26 rows; also read by the general `/casos` list, `load-cases.ts:62`). Each is cheap in the database (2 to 7 ms) but is a 150 ms round trip and a pooled connection.

**F-e. The shell asks from the browser what the layout already read on the server.** On a full load: `components/layout/user/user.tsx` (`useProfile`: `getUser` + `profiles`), `plan-indicator.tsx` (`useCurrentOrg`: `getUser` + `memberships` + `profiles`, then `org_entitlements`), `announcement-banner.tsx:42-48` (`getUser` + `announcements` + `announcement_dismissals`, both tables empty), `notifications.tsx:92-95` (`getUser` + `notifications`, again every 60 s), `support-widget.tsx:70` (`platform_settings`). Four `GET /auth/v1/user` and seven REST calls for values the layout holds in `viewer`/`context` (`layout.tsx:75-93`). This is why `profiles` (22,504 as `authenticated`) and `memberships` (20,004) are called more often than `org_entitlements`.

**F-f. A server action re-runs the world.** A typical action (`lib/cases/actions.ts:201-215`): middleware 1 + context 5 + the write 1 + `revalidatePath` x3, which re-renders layout and page in the same response: context again if the action and the render do not share React's cache (not verified) + layout 1 + the page (about 100 on a case). `recordAudit` adds a third `getUser` and an insert where it is used (`lib/audit.ts:22-24`, 38 call sites). 206 `revalidatePath` calls, 11 of them on `"layout"`; 156 `router.refresh()` in 84 files. A refresh re-renders from the root: 7 + the page.

**F-g. Navigation between two screens** (soft): the layout is kept, so middleware 1 + context 5 + the page's own reads, **plus the pending center's 20**. `/casos` -> a case: about 6 + 110 + 20. Back to `/casos`: read again (dynamic pages are not kept by the client router in Next 15 without `staleTimes`).

**F-h. The home is all-or-nothing on one of 28 parallel reads.** `inicio/page.tsx:255-256`: when `firm_today` fails the page returns `{ kind: "error" }` though 27 other answers arrived. Each of the 28 calls checks the membership again and takes its own pooled connection; with 10 connections the 28 run in three rounds, which is where "6 to 36 s together" comes from. Reads only the home has: `firm_one_timeline` 3,942 ms mean, `firm_home_numbers` 2,483, `firm_content_week` 1,887, `firm_one_work` 1,654, `firm_case_stock` 1,222: any of them alone is near half of the 8 s limit under load.

**F-i. `/c/[token]`**: 15 functions each resolve the same token (open + 14), then the brand takes three more hops through the service role and storage. `anon` has a 3 s statement timeout, so the passenger's page is the first to fail when the host is slow. Counted: `client_link_open` 282 calls at 164 ms.

**F-j. "Pulse first" costs a hop on five screens** (`inicio/page.tsx:122`, `load-case.ts:207`, `atendimento/page.tsx:126`, `funil/page.tsx:28`, `protocolo/page.tsx:25`). It exists only because the rows and the mark are read in different transactions; one function returning both from one snapshot removes the hop and the race it guards against.

## 6. Service role or session client (question 5)

Page loaders of the logged area read **only with the session client**, under RLS: `createServiceClient` appears in 111 files, but under `app/(dashboard)` outside action files only in `settings/billing/billing-server.ts`. That follows rule 5 and should stay. The service role multiplies round trips in two places only: `readClientBrand` (anon RPC, then service `files`, then storage) and actions shaped "session RPC to ask, service RPC to record" (`lib/cases/actions.ts:375-400`). The token pages use an anon client with definer functions: correct, just too many of them.

## 7. Design or host?

| Would recur on any host | Hurts only because the host is tiny or far |
|---|---|
| Fan-out larger than the pool (28, 57, 100+ concurrent calls over 10 connections) | 150 ms per hop (gone in-region, but 13 to 15 hops and 100 HTTP requests remain) |
| The header polling 14 functions a minute per tab through the app server | Each small function taking 100 to 600 ms for 30 cases (the functions auditor's) |
| Two auth calls per request, no deadline, outage = logout | The auth server stalling at all |
| No cross-request cache, duplicates, N+1 per draft and per filing | 18 MB per warmed connection mattering |
| Reads as server actions queued in front of writes | |

## 8. What to keep

- The session client under RLS for every read, and `getMemberContext` under React `cache`: the right spine.
- AAL read from the token locally; menu links without prefetch; `Promise.all` over independent reads.
- **The newest screens are already the target**: `/tarefas` (`firm_task_board`), `/pessoas`, `/numeros`, `/marketing/retomadas`, `/trabalho-do-one`, `/marketing/funil` (`firm_funnel`) read one to three functions that return the screen as JSON. The old screens (case, home, attendance, finance, publications, filing, library) are the ones to bring to this shape.
- Reads that fail hide a card and never say "nothing" (the home's `.catch(() => null)` discipline), and no personal data in URLs.
- `useLiveRead` asking its pulse from the browser straight to Supabase, not through the app host.

## 9. Starting over

**Per request, always: the session check, and it is local.** Verify the access token's signature in the middleware (asymmetric signing keys and `getClaims`, JWKS cached in memory), read `aal` from the same claims, refresh only when it expired, with a deadline (2 s) and "keep the page, say the session could not be confirmed" instead of a redirect when the auth server does not answer. Matcher: skip prefetches and requests with no session cookie. Cost: **0 round trips**.

**One viewer read.** `my_viewer()` returns membership, firm, modules, profile, superadmin, finance level, whether a second factor is owed, the seat ceiling: one function, one RT, replacing 7. It needs no argument (a person has one firm, enforced by the database). Entitlements leave the context and are read where a limit is enforced. The shell's client components take everything from `ViewerProvider`: no browser read on mount.

**One read model per screen, composed in SQL.** `screen_home(period)`, `screen_case(id)`, `screen_inbox(filters, conversation)`, `screen_finance(tab)`, `client_link_view(token)`: each a `stable` function that checks the firm once and returns one JSON with the screen's stamp taken in the same snapshot (no "pulse first" hop, no race). Inside, they call the functions that exist today, so the rules stay where they are and tested. Because a function can resolve the firm from `auth.uid()`, viewer and screen go out together: **1 hop**. Where a part is slow (the home's numbers and timeline), split into two functions and stream the second under `Suspense`: a slow card never takes the page with it, and the 8 s limit applies per part. A direct SQL connection with `set local role` would also work, but PostgREST RPC keeps the tooling the project has (`check:db-refs`, pgTAP per function) and needs one connection per screen instead of ten.

**The header reads a count, not the world.** `my_attention()` returns the badge and the groups in one function; the browser asks the firm's stamp straight to Supabase (as `useLiveRead` does) and asks for the list only when the stamp moved or the panel opens. On `/inicio` the page hands its own answer to the header. Never a server action for a read.

**Cache across requests**, each with a tag the operator's write invalidates: reference data (`product_modules`, `platform_settings`, `courts`, `court_systems`, `airlines`, `psc_providers`, `piece_kinds`, `deadline_acts`, `law_areas`, `minimum_wages`) for 10 to 60 minutes in the server process; the launch stage 60 s. Per-firm data is never cached on the server: the stamp says when to read again. Client router: `staleTimes.dynamic` of 30 s so "back" does not read again, with the stamp correcting it.

**Writes return what changed.** An action answers with the new stamp and the card it touched; the client re-reads that card (one function), not the route. `revalidatePath` only where another route really changed.

**Budget to hold**, enforced by a test that counts the calls of each loader against a fake client:

| | Today | Budget | Floor in-region |
|---|---|---|---|
| Middleware | 1 auth RT, no deadline | 0 | 0 |
| Full page load, any screen | 14 to 127 (+20 header, +11 browser chrome) | 2 (viewer + screen), 3 where a slow part streams | 2 to 4 ms |
| Soft navigation | 6 + page + 20 | 1 to 2 | 2 ms |
| Server action | 7 + the page again | 1 write + 1 card | 4 ms |
| Header, per minute per tab | 20 | 1 stamp (browser), list on change | n/a |
| `/c/[token]` | 19 | 1 | 2 ms |

Estimated effect (from the counts above, not measured): requests from the app server to the database per home view 36 to 40 -> 2; per case view about 110 -> 2 to 3; the header's 43% of `authenticated` database time -> a stamp read; the context's 8% (`org_entitlements`, `memberships`, `profiles`, `product_modules`, `firm_finance_access`: 2,937 s) -> one small function. The latency floor of the case falls from about 2.1 s to 150 to 300 ms with the database still in Virginia, and to under 10 ms in São Paulo.

## 10. Order of work (cheapest first)

1. Header: stop the per-minute server action; one function; reuse the home's answer. (Removes the largest load with no screen change.)
2. Middleware: local verification, deadline, no redirect on an auth failure; skip prefetches.
3. `my_viewer()`; entitlements out of the context; shell from `ViewerProvider`.
4. Reference data cache.
5. `screen_case`, then `screen_home`, then inbox, finance, client link; a call-count test per loader.

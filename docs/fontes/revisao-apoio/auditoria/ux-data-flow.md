# How fast and how robust the screens feel (dimension `ux-data-flow`)

Read on 2026-12-08 from the tree on disk (read-only), the three facts files and `db/rpc_calls.json`. Round-trip counts per screen are the sibling report's (`request-fanout.md`), re-checked by reading the loaders; everything else was read or counted here. "Hop" = one sequential São Paulo to Virginia round trip, 120 to 220 ms today (host-facts).

## 1. What exists

| Fact | Value | Source |
|---|---|---|
| Loading boundaries | 50 `loading.tsx`, all whole-page `PageSkeleton` | `find app -name loading.tsx` |
| `<Suspense>` inside pages | 0 (2 in all: the shell and `auth/layout`) | grep |
| Error boundaries | 1 (`app/(dashboard)/error.tsx`); none at the root, none on `/c`, `/t`, `/vaga`, `/acordo`, `/auth` | find |
| Loaders that answer `kind: "error"` for the whole page | 88 files | grep |
| `router.refresh()` | 156 calls in 84 files | grep |
| `revalidatePath(` | 210 calls in 80 files (34 on `/casos/${id}`, 25 on `/inicio`) | grep |
| Views that refresh and also import actions that revalidate | 43 of the 84 (upper bound of double reads) | script over imports |
| `useOptimistic` / `unstable_cache` / `revalidateTag` / `staleTimes` / Realtime channels / SWR or react-query | 0 / 0 / 0 / 0 / 0 / 0 | grep, `next.config.ts` |
| Server actions | 625 exported in 127 files; 98 are reads by name (`read*`, `list*`, `search*`, `load*`...) | grep |
| Screens that follow a pulse | 7 (`useLiveRead`) | grep |
| ... that keep the last good drawing when a refresh fails | 1 (the case, `case-view.tsx:149-155`) | grep `lastReady` |
| Message catalog handed to the browser on every route | 1,077,962 bytes (255,729 gzip); `product` namespace 941 kB | `app/layout.tsx:108,152`, `gzip -c` |

The shape of every screen is the same: a server component awaits one loader (`loadHome`, `loadCase`, `loadInbox`...), the loader awaits everything in one or more `Promise.all`, and hands one state object to one `"use client"` view. A change (the person's write, ONE's work, a client) is followed by reading the whole route again.

## 2. Q1: click to content on the six most used screens

Before any page: the middleware (`supabase.auth.getUser()`, 1 hop, on every navigation, action, refresh and link prefetch: `packages/auth/src/middleware.ts:56`), then `getMemberContext` (`lib/member/context.ts:85-117`: `getUser`, 3 reads, `org_entitlements`; 3 hops). On a hard load the layout adds `firm_finance_access` and nothing can be sent before it resolves (`(dashboard)/layout.tsx:39-74`, no boundary above it).

| Screen | Blocks first paint | Blocks content | RT (request-fanout) | Seen while waiting | Blocks interaction |
|---|---|---|---|---|---|
| `/inicio` | hard load: 5 hops, then a **white overlay** until hydration (finding 10); soft: 1 hop to the skeleton | `firm_pulse` alone (392 ms mean), then one `Promise.all` of 29 (`inicio/page.tsx:118-232`); content waits for the slowest | 36 to 40 | "home" skeleton, then everything at once | header's `readPendingCenter` in the action queue |
| `/casos` | same | one wave: `firm_cases` 709 ms + `firm_case_stock` 1,222 ms means (`casos/load-cases.ts:51-69`) | 14 to 15 | "list" skeleton | filter, page, search are server actions (queued) |
| `/casos/[id]` | same | `case_pulse` (372 ms), `cases`, a wave of about 57, a wave of about 40, `proposalsFor` (`load-case.ts:207-663`) | 107 to 127, 13 to 15 hops | "record" skeleton; not even the case's name, which the list already had | all six tabs hydrate (21,965 lines of TSX mounted, `case-view.tsx:561-571` `hidden`); `readCaseForecast`, `lookAtCaseNow`, `readPendingCenter` in the queue |
| `/atendimento?c=` | same | pulse, wave of 9, the row, wave of 7, wave of 2 (`atendimento/page.tsx:126-245`) | up to 45, 8 to 9 hops | "split" skeleton; picking another conversation reads the list, team, areas, quick replies and rooms again | up to 60 row links prefetching through the middleware (`conversation-list.tsx:318-326`, `CONVERSATIONS_SHOWN = 60`; estimate, not seen on the wire) |
| `/publicacoes`, `/prazos` | same | one wave, then 1 to 2 awaits in a row (`prazos/page.tsx:33-55`) | 15 to 28 | "list" skeleton | |
| `/c/[token]` (client's phone) | **no `loading.tsx`**: blank page through `client_link_open`, then 14 `client_link_*`, then brand, file, signed URL in a row (`c/[token]/page.tsx:40-53`, `client-link.ts:299-313`, `client-brand.ts:25-43`) | the same | 19, 5 hops | nothing | a 1 MB catalog to parse; one client tree of 4,961 lines, no dynamic import |

Measured cost of the design on the home: the functions one view calls add up to **18.6 s of database time by their recorded means** (`rpc_calls.json`: `firm_one_timeline` 3,942 ms, `firm_home_numbers` 2,483, `firm_content_week` 1,887, `firm_one_work` 1,654, `firm_case_stock` 1,222...). Because one boundary awaits all, the list the home exists for (`firm_today` 452 ms + `firm_pending` 352 ms) is held by "what ONE did" (3.9 s mean, a side card). That ordering is design, not host: on a bigger host the numbers shrink and the list still waits for the slowest card.

## 3. Findings

### F1. One loader and one boundary per page: content is gated by the slowest read (design)
0 inner `<Suspense>`; 88 loaders answer for the whole page. Time to content is the maximum of N reads and the chance of a blank page grows with N. Illustration (arithmetic, not a measurement): with a 1% chance of one read failing, 30 required results fail 26% of loads.

### F2. After a write the whole route is read again, often twice (design)
- Actions call `revalidatePath` (210), so the action's own answer carries the route rendered again from the root; the view then calls `router.refresh()` (156). 43 views do both. Example: `sendMessage` awaits the vendor delivery inside the action (`lib/whatsapp/actions.ts:121-139`), revalidates three paths (`:71-75`), and the composer's `onSent` refreshes again (`inbox-view.tsx:75`, `thread.tsx:669`). No optimistic bubble.
- The case: `useCaseAction` says "Feito" at the answer (good), then `settle` waits 4 s for the action's drawing (`case-action.tsx:25`, `OWN_DRAWING_MS`) and, if it has not come, asks a second full reading (`land`, `:193-207`), holding every control of the case locked for up to 20 s (`LAND_LIMIT_MS`, `:15`). A full case reading has a floor near 2 s today and took far longer under load, so the slow regime doubles its own load.
- Nothing is patched in place: 0 `useOptimistic`, and no action returns the changed card.

### F3. Reads go through server actions, which Next runs one at a time, in the same queue as the person's writes (design)
Next 15.5.18 queues router actions (`node_modules/next/dist/client/components/app-router-instance.js:122-160`): a server action or a refresh waits behind a pending one; a navigation discards a pending server action and then dispatches a **full refresh** (`needsRefresh`, `:57-62,139-141`). 98 of 625 actions are reads. Consequences read in the code:
- `PendingCenter` calls `readPendingCenter()` (12 database reads plus the context, `lib/firm/pending-actions.ts:44-80`) at every change of path and every minute with no in-flight guard (`pending-center.tsx:80-125`). A "Salvar" pressed while it runs waits for it; when a tick takes longer than a minute the ticks pile up ahead of every write; a person who navigates again before it answers pays an extra full refresh of the new page.
- The global search awaits `Promise.all([listFirmCases, searchPeople])` (`use-global-search.ts:33-38`): they run in a row, behind whatever is queued, and an older question is not cancelled, only ignored.
- `useCaseForecast` (`use-forecast.ts:24`) and the lists' paging (`cases-view.tsx:441-469`) share the queue too.
The pulses and the bell do it right: browser straight to PostgREST (`lib/cases/pulse-read.ts`, `notifications.tsx:89-95`).

### F4. The whole message catalog rides on every page, refresh and revalidating action
`app/layout.tsx:108` reads all messages and `:152` hands them to `NextIntlClientProvider`: 1.08 MB (256 kB gzip) in the HTML of every hard load, the passenger's `/c/[token]` and the sign-in included; `[locale]/layout.tsx:30-33` hands them again on the public site. `router.refresh()` and a revalidating action render from the root layout, so each one carries the catalog again and gives every `useTranslations` consumer a new context value (not verified on the wire; it follows from the props and from Next's root render). A client's phone that polls its page every 10 s for 5 minutes (F7) would download about 30 x 256 kB.

### F5. The case: 30 results whose failure blanks it, six tabs always loaded, and seven reads that fail as "nothing"
- `load-case.ts:403-422, 566-609`: `parties, segments, documents, proceedings, links, events, team, airlines, courts, systems, setting, envelopes, consents, facts, told, filings, pieces, flights, course, deadlines, acts, hearings, people, zones, notices, civilCourt, advanced, linksOwed, stages` and the case row: any one failing returns `{ kind: "error" }`. Six of them are reference lists equal for every case (airlines, courts, court systems, acts, zones, colleagues).
- All six tabs' data is read on every open and every re-read, and all panels mount (`hidden`). The person sees one tab.
- Failures drawn as empty (`load-case.ts:531, 560, 680-682, 699`): the lawyers a power of attorney does not name, the history reads, the lawsuit's amounts, the judgment paths, the publication actions, **the sessions of judgment** (the oral-argument limit depends on them). Against "an error is never shown as empty".
- Kept: `lastReady` (`case-view.tsx:149-155`) and `case-stale` (`:503-514`): a failed refresh does not take the case away.

### F6. On the client's page a read that failed is shown as nothing owed
`readClientTasks` (`client-link.ts:330-361`): `signatures.data ... ?? []`, `terms ?? []`, `statements ?? []`, `course ?? []`, `pieceFacts`, `judgments`, `publicationNews`, `residence` on error become empty lists, under `anon`'s 3 s `statement_timeout`. `clientStanding` then counts fewer steps: the client can read "Já feito" with a contract still to sign, and nothing says a part was not read. No `loading.tsx`, no `error.tsx` on `/c`.

### F7. The client's page polls by reading itself whole, each poll writes, and that write re-reads the firm's open case
`client-folder.tsx:153-182`: `router.refresh()` every 10 s for up to 5 minutes while a document waits. Each refresh is 19 round trips (1.66 s of database time by the recorded means) and `client_link_open` sets `last_opened_at = now()` (`0283_court_contact.sql:823`). `case_pulse` hashes whole rows of `client_links` (`0352_meetings_agenda_waits.sql:442`), so every poll of the client changes the case's mark and a lawyer with that case open re-reads all of it (107 to 127 RT) every 10 s for nothing.

### F8. A live refresh that fails replaces a good screen, and the attendance loses what was typed
Only the case keeps its last drawing. On the home, the attendance, the Funil, the Conteúdo, the Site and the filing queue a pulse-triggered refresh that returns `error` replaces the content with an alert. On the attendance the composer unmounts with it (`inbox-view.tsx:69, 256-268`); the text lives in component state with no draft kept (`composer.tsx`, no storage). The attendance asks its pulse every 2 s (`busy: true`, `:83-88`) and re-reads up to 45 RT at each change, so this is the screen most exposed. `failed` of `useLiveRead` is not read by the attendance nor the Site: a pulse that cannot be read leaves them silently behind for 60 s (`PULSE_FAILED_MS`).

### F9. Home and header: one read blanks all; the others vanish or under-count in silence
`inicio/page.tsx:253-254`: `firm_today` failing returns `error` for the whole home. `numbers`, `week` and `attention` say their failure (`home-view.tsx:398-425, 1032-1039`: good, added after the walk of 2026-12-07). The stock, the portfolio, ONE's month line, the content week, the modules line and the timeline are hidden with no word (`home-view.tsx:320, 523, 541, 544`). Worse: `firm_filing_attention`, `firm_publication_acks`, `firm_finance_attention`, `firm_outcome_attention`, `firm_djen_outage`, `my_task_attention`, `firm_team_attention` and the decisions answer `null` on error and `pendingGroups` simply leaves their lines out (`lib/firm/pending.ts:416, 448`): the list and the header's badge then say less than what waits, as if current. The ten attention functions are 15,965 s, 43% of all the database time of signed-in people (`rpc_calls.json`), most of it for a badge.

### F10. A white overlay hides the streamed skeleton on every hard load of the logged area
`app/layout.tsx:113, 131-142`: `#initial-loader`, a fixed full-screen white layer (`public/initial-loader.css`, its spinner commented out: "Uncomment these lines to see an initial spinner"), stays until React mounts (`initial-loader-guard.tsx`) plus a 500 ms fade, or the window's load plus 800 ms, or 5 s (`public/initial-loader.js`). Only the public site and `/c/` are exempt (`lib/public-page-request.ts:13-16`); `/t`, `/vaga`, `/acordo`, `/convite`, `/auth` and the whole dashboard keep it. The 50 skeletons "in the page's shape" are therefore never the first paint of a hard load. Template residue; removal candidate.

### F11. The setup shown in place on `/inicio` pays the whole home first
`inicio/page.tsx:122-235`: the 29 reads run, then `!isSetupAnswered(facts)` returns the wizard and `loadSetupState` reads again (`setup-state.ts`, one more wave of reads); the same for the person's setup (`:249-254`). Every step saved refreshes (`setup-view.tsx:206, 498`) and pays the home's reads again, to throw them away. A new firm's first minutes are the slowest screen of the product.

### F12. A screen restored from the router's cache says "conferido agora" and first checks 20 s later
`use-live-read.ts:87, 93-99`: `checkedAt` starts at `Date.now()` whenever a stamp exists, and the first ask is scheduled after `pulseDelay` (20 s idle). On browser back (the router restores the cached drawing) the case and the home show a drawing minutes old with the time of now. Fix today: ask at mount.

### F13. The books are read whole
`lib/finance/read.ts:143, 210, 296` (`fetchAllPages` over `finance_entries`, `finance_statement_lines`, `finance_bills`), fed to client views by `financeiro/load-finance.ts:127-133`, and read again after each write, twice where the action revalidates `"/financeiro", "layout"` and the view refreshes (`bills-view.tsx`, 9 refreshes). Free with 7 bills; for a firm of thousands of cases it is thousands of rows in 1,000-row pages in a row, serialized to the browser at each save. The project's rule names this as the pattern (`app-ux.md`, "a list read whole"). The other lists are paged in the database (`firm_cases`, `firm_people`, `firm_inbox`, `firm_deadlines`): keep those.

### F14. No client memory of anything
`staleTimes` unset (dynamic pages: 0 s), the menu's links with `prefetch={false}` (`primary-item.tsx:111`, a sensible patch for the middleware's cost), no client cache: Casos, a case, Casos again reads all three in full. 64 client files read Supabase directly, 98 read actions and the RSC loaders are three data paths with no shared cache or invalidation.

Smaller: one `error.tsx` for 107 pages and no `global-error.tsx` (a throw outside the dashboard shows Next's English page); `(dashboard)/error.tsx:13` still speaks of "clinical payloads" (another template); `firm_finance_access` failing in the layout removes the finance menu with no word (`layout.tsx:74, 92-93`); `biblioteca/page.tsx:5` `maxDuration = 300`.

## 4. Q2 to Q5 in short

- **Q2 containment.** Whole-screen failure on one read: the home (`firm_today`), the case (30 results), the attendance (9), every list page. Fails alone and says so: the home's numbers, week and attention; the forecast card; the pending center ("a read that fails says so"); the case's stale banner. Fails alone and says nothing: F5's seven reads, F6, F9's cards and under-counted groups.
- **Q3 over-fetching.** Six tabs for one (F5); the home's reads for a wizard (F11); the header's whole list for a badge; the inbox list for one conversation; reference tables (airlines, courts, court systems, acts, zones) on every case view and every refresh; the catalog (F4); the books (F13).
- **Q4 after a write.** Said as saved at the answer on the case (kept); the answer itself waits for `getMemberContext` (3 hops), the write, sometimes the vendor, and starts a full render. The screen then shows the result after one or two full readings (F2). Stale as current: F12, F9's under-counts, the attendance with a failed pulse (F8).
- **Q5 rule vs screen.** "Saved the moment the write answers": true on the case, in words; the data follows seconds later and the lock lasts as long. "Follows the database by itself": true, at the price of whole-route re-reads, and the client's poll makes it follow noise (F7). "An error is never shown as empty": broken in F5, F6, F9. "Nothing typed lost": broken in F8. "Every route has a skeleton in its form": true, hidden on hard loads (F10), absent on `/c`.

## 5. Design or host

Design (recurs at any size): F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12, F13, F14. The host only sets how often they are felt: 8 s cancellations make F5, F6, F8 and F9 daily instead of rare, and turn F2's second reading into the rule. In-region and on a host with memory, a case view would still be about 110 round trips through a pool of 10, and one failed read of 30 would still blank it.

## 6. Keep exactly as it is

- The five states of a loader (`unavailable`, `no-firm`, `not-found`, `error`, `ready`) and the intent that an error is never an empty list; `lastReady` and the stale banner of the case (extend it, do not replace it).
- The contract of `useCaseAction`: the words at the answer, "Feito" on the button, the note in the card, the toast only when the line is out of sight, the focus returned, never moving under a field being typed.
- The pulse read before the rows (a mark is never newer than what is shown), asked from the browser straight to the database, never on a hidden tab, with the tiers of `pulseDelay` and the back-off after a failure.
- Tabs by `history.replaceState` (`use-case-tab.ts:38`); view, order and page in the address; search in the request body; lists paged and counted in the database by one function.
- A write as one function that receives the firm and audits inside the database (only 38 `recordAudit` calls in the app: the rest is already atomic).
- `soon()` for the work a person waits on; `PageSkeleton`'s shapes that reserve space; `useUnsavedGuard`, `OutcomeDialog`; public pages with no boundary above them (real 404s).

## 7. Starting over: the data-loading architecture

1. **A shell with no awaits.** Who the person is (firm, role, function, modules, finance level, factor) comes from the verified token or one cached `my_context()`; the layout renders at once. The page is a static frame of card slots.
2. **A read model per card, each in its own boundary.** One function per card (`case_top`, `case_tab_cliente`, `home_attention`, `home_timeline`...), each inside `<Suspense>` plus an error boundary that draws "Não foi possível ler X" with its retry in the card's own place. A card answers `{ version, data }`. Reference tables (courts, airlines, acts) are read once per deploy and cached. Tabs load on first open; their marks come with `case_top`.
3. **Versions, not hashes.** `cases.version` and a small `firm_versions(org_id, topic)` bumped by triggers only on changes a person can see (never worker claims, never `last_opened_at`). The pulse is a primary-key read. Optionally one Realtime channel per firm carrying `{topic, id, version}`; polling the version row stays as the fallback.
4. **A client cache keyed by card and version** (TanStack Query, MIT). Reads are GETs (route handlers or PostgREST under RLS), parallel and abortable, never server actions. A version change invalidates the one card. A screen seen before paints from the cache and says since when.
5. **Writes answer with the card.** The write function returns the new version and the card's new read model; the card patches itself, the lock is the card's and lasts one round trip. Optimistic only for reversible acts (a chat bubble "enviando", read marks, a task moved); a legal act (approve a piece, file, confirm a deadline) waits for the answer. No `revalidatePath`, no `router.refresh()`.
6. **The header** counts an indexed `attention_items` table kept by the writes that create and settle a wait; the drawer and the home's list read the same rows, so the badge always equals the list, and it is asked when `firm_versions.attention` moves.
7. **The client's page**: one `client_link_page(token)` (one token check, one round trip), server components with small client islands loaded per step, a `client` message namespace of a few kB, its own boundary, a failure said per section, and a poll of one version number.
8. **Messages per area**: server components translate on the server; a client island receives only its namespace.

Estimates (from the design, not measured): a case from about 110 round trips in 13 to 15 hops to 2 reads in 1 hop (top, open tab), others on demand; after a write from 100 to 240 round trips to 1; the home from one 29-way wait to 5 or 6 cards that each fail alone, the attention list first; the header from about 20 round trips per navigation and per minute to one indexed count when a version moves; the client's page from 19 round trips and 1 MB to 1 and tens of kB.

Order of work if not starting over (cheapest first): remove the overlay (F10); ask the pulse at mount (F12); stop `client_link_open` from writing on a re-read or leave `last_opened_at` out of `case_pulse` (F7); say failures in F5, F6, F9; keep the last drawing and the composer's text on every live screen (F8); guard the pending center and move it and the search off server actions (F3); scope the messages (F4); render the setup before the home's reads (F11); split the home into boundaries (F1); then tabs on demand and writes that answer with their card (F2, F5).

## 8. Open questions (other dimensions)

- Middleware `getUser` on every request and prefetch, the layout's five reads, the pending center's cost: request-fanout.
- What the pulses compute and how often marks move: live-and-polling. Worker bookkeeping inside `case_pulse`: same.
- Production bundle sizes per route were not measured (no production build on disk; `.next` is a dev build): what ships to the browser.
- Whether a refresh re-sends the catalog should be confirmed on the wire (one network trace).
- `(dashboard)/error.tsx` wording and `initial-loader.*`: residue.

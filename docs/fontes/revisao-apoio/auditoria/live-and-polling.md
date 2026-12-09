# What the browser does on a timer (live-and-polling)

Read on 2026-12-08, from the tree on disk. Costs are the means of `db/rpc_calls.json` (pg_stat_statements since 2026-10-21, on the Nano host that lives in swap). Where a number is mine, it says how it was derived.

## 1. Summary

ONE keeps screens current with three things: a hook (`useLiveRead`) that polls a "pulse" from the browser straight to PostgREST, a header "pending center" that polls a server action every minute on every page, and a bell that reads the notifications table every minute. There is no websocket, no SSE and no user presence in the app (`grep` for `.channel(`, `EventSource`, `WebSocket`, `postgres_changes` in `apps/web/src`: zero hits).

The client side is carefully built. The cost is in what the timers ask for:

- A pulse is not a counter. `case_pulse` hashes the full text of the rows of 58 relations per call; `firm_pulse` runs five of the home's own heavy reads and hashes their output. Simple reads on this same host cost 2 to 6 ms; the pulses cost 370 to 390 ms.
- The header's center is the largest poller of all and is not a pulse: 18 PostgREST requests and about 4.4 s of database time per tick, per open tab, on every page, plus one Vercel function.
- A changed mark re-reads the whole route (`router.refresh()`): layout plus every read of the page, 50 call sites on the case.
- My estimate: polling produced about half of all the database time the `authenticated` role has used since October, with five users.

## 2. Every poller

### 2.1 Always on, every page of the logged area

| Poller | File | Cadence | What one tick calls | Measured cost |
|---|---|---|---|---|
| Pending center | `components/layout/pending/pending-center.tsx:44,111-125` | at mount, **on every change of pathname**, every 60 s while visible, on `visibilitychange` | Server action `readPendingCenter` (`lib/firm/pending-actions.ts:35-114`): Vercel function, middleware `auth.getUser()` (`packages/auth/src/middleware.ts:56`), `getMemberContext` (`lib/member/context.ts:87-109`: `getUser` again, `memberships`, `profiles`, `product_modules`, `org_entitlements`), then 12 reads in one `Promise.all` | Sum of means: `firm_today` 452 + `firm_pending` 352 + `firm_filing_attention` 465 + `firm_finance_attention` 471 + `firm_publication_acks` 197 + `firm_outcome_attention` 231 + `firm_djen_outage` 129 + `my_task_attention` 656 + `firm_team_waits` 677 + `firm_team_attention` 647 + `org_entitlements` 112 + small reads ≈ **4.4 s of database time, 18 PostgREST requests, 2 auth-server requests** |
| Bell | `components/layout/notifications/notifications.tsx:87-145` | mount, every 60 s while visible, `visibilitychange`, and on `SCREEN_CHANGED` (at most once per 3 s) | `auth.getUser()` (network, to the auth server on the same 426 MB host) + `notifications` top 30 | `notifications` 6.1 ms; 7,529 calls |
| `sweepWhileUsed` | `app/(dashboard)/layout.tsx:54`, `lib/firm/pending-actions.ts:41` | every layout render and every center tick; gated to once per 5 min per server instance | `platform_settings` (clock beat), then nothing while the clock is alive | 2.7 ms |

One center tick fires 12 requests at once into a PostgREST pool of 10 connections: one idle tab can fill the pool by itself once a minute.

### 2.2 Screens that follow a pulse (`useLiveRead`, seven screens)

Cadence (`lib/cases/pulse.ts:39-63`): idle 20 s; 1.5 s for 30 s after the person acts; 2 s while `busy`; 4 s until two minutes after an action; 60 s after a failed read; a pulse unanswered in 8 s counts as failed (`use-live-read.ts:15`). Nothing while hidden; an extra ask on `visibilitychange` and on `focus`. One ask in flight at a time.

| Screen | Hook | `busy` | Pulse | Mean ms | Calls |
|---|---|---|---|---|---|
| Case `/casos/[id]` | `case-view.tsx:195` | ONE at work on the case | `case_pulse` | 372 | 10,269 |
| Home `/inicio` | `home-view.tsx:249` | never | `firm_pulse` | 392 | 1,243 |
| Attendance `/atendimento` | `inbox-view.tsx:83` | **always `true`** (2 s for as long as the tab is visible); hidden: every 30 s when browser notices are on without push (`:159`) | `firm_inbox_pulse` | 70 | 1,172 |
| Filing queue `/protocolo` | `filing-queue-view.tsx:143` | a package requested or a batch in course | `filing_pulse` | not in the dump | 0 |
| Funil | `funnel-view.tsx:184` | never | `funnel_pulse` | 120 | 27 |
| Conteúdo | `content-view.tsx:134` | a piece being produced | `firm_content_pulse` | 56 | 106 |
| Site | `site-view.tsx:87` | ONE building | `firm_site_pulse` | not in the dump | 0 |

On change all seven call `router.refresh()` (the case through `actions.follow` → `land()`, `case-action.tsx:197`).

### 2.3 Work-scoped pollers (bounded; they stop by themselves)

| Where | Cadence | Stops |
|---|---|---|
| Client folder `c/[token]/client-folder.tsx:157,175` | 10 s `router.refresh()` | 5 minutes after the document or the finish |
| Publications `publications-view.tsx:337-358` | backoff (`pollDelay`), one at a time | `READING_POLLS` turns |
| Library, setup steps (`library-view.tsx:260`, `setup-view.tsx:279`, `setup-office.tsx:190`, `setup-areas.tsx:96`, `setup-personality.tsx:65`, `passenger-setup-pieces.tsx:104`) | 3 to 6 s, server action | when ONE's work on the item ends |
| Pix panel `assinatura/pix-payment-panel.tsx:110` | 4 s | payment |
| Agency dialogs (`new-passenger-dialog.tsx:166`, `trip-dialog.tsx:123`), `trip-flight.tsx:63` | 2.5 s / 60 s | dialog closed |
| Agreement `acordo/[token]/agreement-view.tsx:98` | 10 s | 5 minutes |
| Test chat `t/[token]/test-chat.tsx:163,171` | 2 s and 8 s | page closed (5,947 calls of `test_chat_thread`) |
| Connection card `connect-card.tsx:163` | 3 s visible, 10 s hidden | connected |
| `lookAtCaseNow` `case-view.tsx:255-273` | once per stamp, at most 5 a minute | not a timer loop |

Local clocks that call nothing: `case-at-work.tsx:125`, `impersonation-banner.tsx:76`, `agenda-calendar.tsx:65`.

`router.refresh()` is written 156 times in 84 files; most are after a person's own write, not timers.

### 2.4 Requests per minute for one visible tab

PostgREST requests and database time per minute, shell included (center 18 + bell 1 = 19 requests, 4.45 s):

| Screen and state | Pulses/min | PostgREST req/min | DB time/min | Share that is the header center |
|---|---|---|---|---|
| Any page with no pulse | 0 | 19 | 4.4 s | 100% |
| Home, idle | 3 | 22 | 5.6 s | 79% |
| Case, idle | 3 | 22 | 5.6 s | 79% |
| Case, ONE at work | 30 | 49 | 15.6 s | 28% |
| Case, 30 s after an action | 40 (rate) | 59 | 19.3 s | 23% |
| Attendance, always | 30 | 49 | 6.5 s | 68% |
| Funil, idle | 3 | 22 | 4.8 s | 92% |

Plus 3 requests a minute to the auth server (two `getUser` in the center's path, one in the bell) and one Vercel function with its middleware. A refresh triggered by a changed mark is on top of this.

An idle tab on the home therefore keeps about 9% of one database core busy (5.6 s of 60) with nobody touching it.

## 3. What the pulses compute, and why they are not ten milliseconds

The comment in `lib/cases/pulse.ts:43` says "one light question to the database (about ten milliseconds for the fullest case)". On this host a one-row or small-table read really does cost that: `product_modules` 2.0 ms, `psc_providers` 2.9 ms, `notifications` 6.1 ms, `claim_filing_batch` 8 ms. The pulses cost 35 to 190 times more because of what they compute, not because of the host.

**`case_pulse`** (latest definition `packages/db/migrations/0352_meetings_agenda_waits.sql:404-554`; redefined in 12 migrations since 0096, once for nearly every new card; 12.3 kB):

- one `md5` over 69 subselects on 58 distinct relations, two of them functions (`case_chat_data`, `publication_triage_states`);
- 40 of them are `string_agg(t::text ...)`: the **whole row as text**, every column, sorted. `case_drafts` (62 columns, about 18 kB a row on disk: 0.3 MB for 17 rows) carries `template_body` and `approved_body`, the full text of each piece (`packages/db/src/schema/schema.ts`, `caseDrafts`), so every pulse detoasts and hashes every draft of the case. `publications` (54 columns), `deadlines` (48), `hearings` (35), `lawsuit_facts` (36), `people`, `case_documents` go the same way;
- plus `cases%rowtype::text`, `is_org_member`, `case_advance_setting`, and a second read of `case_advances`;
- PL/pgSQL, `security definer`: a fresh connection compiles and plans it (host-facts: a connection grows from 1.5 to 18 MB after the home's reads).

**`firm_pulse`** (`0388_home_follows_content.sql:10-29`) is `md5` of `firm_today()` (224 lines of PL/pgSQL, 452 ms as its own call) + `firm_pending()` (200 lines, 352 ms) + `firm_case_journey()` + `firm_publication_acks()` (197 ms) + `firm_team_waits()` (677 ms) + three counts. It recomputes the home's heaviest readings to learn whether they changed. It cannot cost less than the reads it wraps.

Both grow with the data: `case_pulse` with the size of the case's rows, `firm_pulse` with the firm's whole stock. The measured firms have at most 24 cases; a mass-litigation firm has thousands. This is a design cost, not a host cost.

The later pulses show the cheaper pattern the code already knows: `firm_content_pulse` (`0389:256-280`, `count` and `max(updated_at)` of four tables, 56 ms), `firm_inbox_pulse` (`0352:337-398`, 70 ms), `firm_site_pulse` (`0393`), `filing_pulse` (`0316:47-94`, which names its columns on purpose: "never `updated_at`, which the runner's touch moves every few seconds").

## 4. What happens when a mark changes

1. `onChange` is `router.refresh()`: Next re-renders the whole route on the server. That is a Vercel function, the middleware (`getUser`), the dashboard layout (`getMemberContext` with 5 requests, `resolveGate`, `firm_finance_access` at 104 ms, `layout.tsx:39-73`) and every read of the page: 50 `.rpc(`/`.from(` call sites in `casos/[id]/load-case.ts` (about 33 in one `Promise.all`, `:240-272`), about 25 on the home (`inicio/page.tsx:151-235`), 11 + 15 on the attendance. The page reads its pulse again first (`load-case.ts:207`, `inicio/page.tsx:118`).
2. The new drawing carries a new stamp, which fires `SCREEN_CHANGED` (`use-live-read.ts:97`) and the bell reads again.
3. Nothing is refreshed card by card. A document checked by ONE re-reads the deadlines, the fees, the courts table, the airlines list.

The pulse answer already carries what the top of the case most often needs (`advance.running`, `due`, `waiting_since`, `checked_at`, `0352:542-551`), and the screen throws it away: `case-view.tsx:197-199` keeps only `stamp`.

**How often the mark moves.** Not measured (no table of stamp changes exists). From the SQL:

- `case_pulse` includes worker bookkeeping: `case_advances.claimed_at/checked_at/woken_at/after` (`:429`), and through whole rows `case_drafts.work_claimed_at/work_attempts/work_claims`, `case_documents.processing_claimed_at/processing_attempts`, `case_statements.work_claimed_at`. Each claim and each release by a worker is a new stamp, so one look by ONE costs at least two full re-reads (claimed, then recorded) besides the reads for what it actually wrote.
- A case with nothing to do is "parked" every 360 minutes and `checked_at = now()` is written (`0055_client_progress.sql:789-792`): an idle open case re-reads itself every six hours for nothing.
- `firm_pulse` includes `max(case_events.at)` and `count/max(updated_at)` of `cases` for the **whole firm** (`0388:22-23`): any event on any case of the firm re-reads the whole home. On a firm where ONE works all day the home would refresh at nearly every 20 s ask.

Indirect measure: `case_pulse` was called 10,269 times and the reads the case page makes once per render (`case_module_version` 614, `case_document_needs` 610, `case_free_justice` 725, `case_notices` 1,220) 600 to 1,200 times, so roughly one pulse in 8 to 16 was followed by a full reading (an upper bound: navigations are in that count).

**Same read three times.** One view of the home computes `firm_today`, `firm_pending`, `firm_publication_acks` and `firm_team_waits` three times (the page at `:152-221`, inside `firm_pulse` at `:118`, and the pending center's mount), and six more attention functions twice (page + center). Then the pulse repeats five of them every 20 s and the center all ten every 60 s.

**The center grows with every feature.** `firm_pending` has 8,549 calls, `my_task_attention` 931, `firm_team_waits` 806: each feature appended one more RPC to the every-minute tick. The historical average tick was about 1.9 s of database time (15,966 s over 8,549 ticks); today's is 4.4 s.

## 5. Share of the database's time, and the scale

**Share so far (estimate).** The ten attention functions total 15,966 s. `firm_pulse` has 1,243 calls, so the home rendered at most that many times and at least 85% of those functions' calls came from the header center: about 13,600 s. The pulses add 4,402 s (`case_pulse` 3,823, `firm_pulse` 488, `firm_inbox_pulse` 82, others 9). Together about 18,000 s of the 36,791 s the `authenticated` role used: **about half**, a quarter of all database time (70,268 s), from five users.

**50 firms × 5 people × 2 tabs = 500 tabs.** Timers stop in hidden tabs, so I give both ends: 250 visible (one per person) and 500 (two windows). Mix assumed: 40% home or a list, 40% an idle case, 20% attendance → 27.4 PostgREST requests and 5.8 s of database time per visible tab per minute.

| | 250 visible | 500 visible |
|---|---|---|
| PostgREST requests per second, polling alone | 114 | 228 |
| Database seconds per second, at the measured means | 24 | 48 |
| Auth-server requests per second | 12 | 25 |
| Vercel functions per month (8 h × 22 days), center alone | 2.6 M | 5.3 M (each also runs the middleware) |

At the measured costs, idle polling alone asks for 24 to 48 cores. The means are inflated by swap and by the tick's own 12-wide burst into 10 connections; if a right-sized host in São Paulo ran each function ten times faster (an assumption, not measured), it is still 2.4 to 4.8 cores busy with nobody acting, before one case is worked, and it grows with each firm's stock. Each case with ONE at work adds 27 requests and 10 s of database time a minute per tab watching it.

## 6. `sweepWhileUsed`

`lib/jobs/while-used.ts:24-38`. Called on every render of the dashboard layout (so also on each polling-driven `router.refresh()`), on every center tick, and on the client's link pages (`c/[token]/page.tsx:45`, `assinar/page.tsx:31`, `acordo/[token]/page.tsx:93`).

- Normal case: once per five minutes per server instance (a module variable, so each Vercel instance counts by itself) it schedules an `after()` that reads the clock's beat mark and returns. Cost: one 2.7 ms read. Fine.
- Clock silent for 15 minutes: the same `after()` imports the whole registry (58 imports) and runs the 56 of 109 sweeps flagged `whileUsed`, one after another, for up to 150 s of starts (`USE_BUDGET_MS`), with the service role, **inside the Vercel function of the page view** (after the answer, so the person does not wait). Fourteen sweeps run AI tasks (drafts, readings, pautas). So yes: a page view can carry minutes of heavy work. No `maxDuration` is declared for the dashboard routes; whether the host cuts the work mid-sweep is not verified (the claims fence it either way).
- **It fires when the database is least able to take it.** The clock writes its mark to the same database *after* its round, stamped with the slot's start (`clock/main.ts:32-36`), and a beat that overruns skips the next slot (`:64`). With beats of 300 to 500 s (host-facts, 2026-12-08) consecutive marks are 10 minutes apart and the mark's age passes 15 minutes while the clock is alive. Every Vercel instance then starts its own round against a stalled database. Plausible from the code and the measured beats; not confirmed in logs.

## 7. What is well built and should stay

- `useLiveRead`'s client logic: nothing while hidden, one ask in flight, 8 s to count as failed and 60 s before asking again, the failure *said* to the person, the hot window after an action, no second refresh for the same stamp, `latest`/`shows` so a person's own write does not read the screen twice.
- Pulses go from the browser straight to PostgREST under the person's session (2026-11-14), so a waiting screen costs the app host nothing.
- The work-scoped pollers with a hard stop (client folder, publications with backoff, library, Pix).
- `lookAtCaseNow`: bounded, claimed in the database, never in a support visit.
- The named-column pulses (`filing_pulse`, `firm_site_pulse`, `firm_content_pulse`).
- No third party in the logged area.

## 8. Findings (ranked)

1. **The header center is the heaviest poller** (18 requests, 4.4 s DB, a Vercel function, every minute and every navigation, every page). Design.
2. **`firm_pulse` recomputes the home to see whether it changed.** Design.
3. **`case_pulse` hashes whole rows of 58 relations, piece texts included.** Design.
4. **A changed mark re-reads the whole route.** Design.
5. **The mark moves for worker bookkeeping the screen does not show.** Design.
6. **Polling at scale: 114 to 228 req/s and 24 to 48 DB-seconds per second for 500 tabs.** Design, made visible by the host.
7. **The attendance asks every 2 s forever** (`busy: true`). Design.
8. **`sweepWhileUsed` can run 56 sweeps in a page view and triggers on a slow database.** Design (risk).
9. **The home computes four reads three times and six twice per view.** Design.
10. **The case screen discards the pulse's own `advance` answer** and re-reads everything to show "ONE at work".
11. **Three `auth.getUser()` round trips a minute per tab** for timers (bell `notifications.tsx:92` needs none: RLS already filters; `getSession` is local).
12. **The center re-reads on every pathname change**: ten cases opened in a minute are ten 4.4 s ticks.
13. **The pulse has to be rewritten for every new card** (12 definitions of `case_pulse`; 0298 found nine tables it had missed): the hash is not safer than a counter.
14. Returning to a tab fires the center, the bell and the pulse together (about 20 PostgREST requests and 3 to the auth server in one burst).

## 9. Starting over

**A version per firm and per case, kept on write.** `case_versions(case_id, org_id, v bigint, topics jsonb)` and `firm_versions(org_id, v, topics)`. Bumped by statement-level triggers on the case-scoped tables, declared `after update of <the columns a person sees>` so a worker's claim never bumps; `topics` holds a counter per card (`documents`, `drafts`, `filing`, `attention`, `inbox`). The pulse becomes a primary-key read under RLS: 2 to 6 ms on today's host by the measured simple reads. A catalog test (pgTAP) fails when a case-scoped table has no bump trigger, which replaces the hand-kept hash.

**Push, with the poll as fallback.** Supabase Realtime already runs on the host and nothing uses it. The trigger that bumps a version also broadcasts `{kind, id, v, topic}` on a private channel per firm (authorized by RLS on the channel). One websocket per browser (a `SharedWorker` or a `BroadcastChannel` leader, so two tabs share it). The fallback when the socket is down is the one-row version read every 60 s. The payload carries ids and counters only, never client data, and the browser talks to the same first-party backend it already calls for the pulses: no tracker, no new vendor. Passenger links by token get no socket; they keep their bounded polls.
SSE through the app host is the wrong fit on Vercel (a function held open per tab); an SSE relay on the VPS (one `LISTEN` connection fanned out) works but is one more public service to run. Realtime's connection quota per plan is not verified and must be checked before choosing.

**Refresh the card, not the route.** Each card reads through one function per topic (`case_card(case, topic)`), cached in the client by `[case, topic, v]`; a bump of `drafts` refetches the drafts card alone. First paint stays a server render with one `case_read(case)` returning every topic in one round trip instead of 50.

**The header.** `attention_items` as rows kept on write (kind, case, who, due_at); the badge is an indexed count, read once at sign-in and again only when `firm_versions.topics.attention` moves. The home, the center and the pulse stop computing the same ten functions.

**Trade-offs.**
- A hash of the output catches changes that come with time alone (a wait becomes late at 14:00); a counter does not. Each reading must return `next_change_at` and the client sets one timer for it, or the clock bumps the version when a threshold passes.
- A missed trigger is a silently stale screen. The catalog test and the 60 s fallback bound it; today's hash misses too (0298).
- A version row is a hot row: concurrent writers of one case queue on it. Bump once per statement, at the end of the transaction; or append to a small change log and take `max`.
- A socket per browser is memory on the realtime server: on a 426 MB host it competes with Postgres. It needs the right-sized host first; until then the one-row poll alone already removes about 99% of the polling's database time.

**Estimate.** 250 visible tabs, fallback poll only: 4 requests per second and about 0.02 database seconds per second (250 × 1/min × ~5 ms), against 114 and 24 today. With push: zero while nothing changes. Per change: one card's read instead of 26 to 55.

**Order without a rewrite.** (1) one `firm_attention(org)` function for the center, asked on the firm's mark instead of the minute and the pathname; (2) `case_pulse` and `firm_pulse` as version reads; (3) attendance `busy` only while a conversation is open and recent; (4) use `advance` from the pulse; (5) cards with their own reads; (6) realtime last.

## 10. Open questions (other dimensions)

- Whether `after()` on the dashboard routes is cut by the host's duration limit, and whether a `whileUsed` round ran on 2026-12-08 (Vercel logs; infrastructure).
- `getMemberContext` costs 5 requests and two `getUser` on every server action and render (request path).
- `firm_today`, `firm_pending`, `my_task_attention`, `firm_team_waits` at 350 to 680 ms for firms of 24 cases (database functions).
- The test chat polls every 2 s (5,947 calls) though "offered no longer" since 2026-11-11 (residue).
- `track_product_event` 264 ms a call, 1,561 calls from the browser (costliest calls).
- Realtime's concurrent-connection quota on the plan the owner will choose (infrastructure).
- `revalidatePath` is written 272 times: every write re-reads the whole route in its own answer (request path).

# Security and invariants: what a reorganization must preserve, and what the guarantees cost today

Scope: RLS, the definer functions and their checks, grants, the second factor, the support-session fence, the vault, the audit trail, privacy, the pages by token, the service role, the two-firm tests. Read-only review of the tree on disk on 2026-12-08. Numbers come from `db/*.json`, from grep, or from `out/_sec_defs.js` (a read-only script that takes the LAST definition of each function from `packages/db/migrations`; 2,051 names resolved). Policies were counted from the migrations (315 by latest name; the live count is 323).

## 1. Verdict in five lines

1. Isolation between firms is sound. I found no path where one firm reads or writes another's rows: 20 of 20 sampled functions and 24 of 24 sampled service-role uses bind the firm correctly, and a scan of all 708 exposed definer functions found none without a caller check that matters.
2. The fence is built for a caller that barely exists. 708 definer functions are executable by any signed-in person through PostgREST, but the browser itself calls 22 of them; everything else is called by the Next server with the person's cookie. The app is already "server only" and pays for "browser direct".
3. The cost of the model is structural, not the checks themselves: identity is re-derived over the network on every server request (2 auth calls + 4 database calls), each read is its own HTTP request and transaction, and policies call a function per row.
4. One real weakness: the platform operator is the least fenced role. 37 of 43 operator-only write functions, 12 directly writable tables and `requireSuperadmin()` ask for no second factor.
5. Starting over: database access from the server only, RLS as the single fence keyed on a transaction-local firm, about ten functions exposed instead of 732.

## 2. What exists

| Item | Number | Source |
|---|---|---|
| Functions in `public` | 2,057 (1,857 security definer) | db-facts.md |
| Executable by `authenticated` | 732 (709 definer, 23 invoker helpers) | db/functions.json |
| of those, volatile (writes) / stable (reads) | 447 / 261 | db/functions.json |
| Executable by `anon` (all 46 are also executable by `authenticated`, so the union is 732) | 46 (33 `client_link_*`, 4 `pax_link_*`, 3 `vacancy_*`, 2 invitation previews, `verify_document`, 2 helpers, 1 event-trigger function) | db/functions.json |
| Backend-only definer functions | 1,148 | db/functions.json |
| Exposed definer functions never called as `authenticated` since 2026-10-21 | 491 of 709 (pg_stat_statements evicted 130 times, so an upper bound) | db/rpc_calls.json |
| Exposed definer functions that take the firm as an argument | 322 of 708 | _sec_defs.js |
| Policies | 315 by name: 294 `for select`, 12 `for all`, 9 other | migrations |
| Policies calling a function per row | `is_org_member` 167, `is_superadmin` 70, `finance_reads` 30, others 45; 54 plain expressions; 0 written as an initplan `(select fn())` | migrations |
| Tables with RLS on and no policy (backend only) | 30 of 313; RLS off: 0 | db/tables.json |
| `guard_impersonation_readonly` statement triggers | 231 of 472 triggers, on 231 tables | db/triggers.json |
| Live definer functions that write an audit event in the same transaction | 422 | _sec_defs.js |
| `recordAudit(` calls in TypeScript (a second round trip, not atomic) | 38 in 23 files | grep |
| `createServiceClient()` calls in apps/web | 301 in 113 files (36 server-action files, 9 route handlers, 0 pages) | grep |
| pgTAP | 366 files, 5,553 planned assertions, 351 files act as a signed-in caller, 683 `throws_ok` lines | grep |

## 3. Question 1: what enforces isolation on each path

**Person's token to PostgREST to a definer function (the main path).** `apps/web/src/lib/member/context.ts:82` builds the session client; 1,036 distinct RPC names are called from code. The function is the fence: it checks `auth.uid()` and `is_org_member(target_org)` (0000_init.sql:153) or loads the record and checks the record's own `org_id`. RLS does not apply inside (the definer owns the tables). A second layer exists for the 190 tables read with `.from()`: 245 `grant select ... to authenticated` plus a select policy. Writes have no table grant at all (only `profiles`, `notifications.read_at`, `onboarding_state`, `leads.opted_out_at`, `audit_events` insert, `announcement_dismissals`, and the 12 operator tables): the default privileges revoke everything (0000_init.sql:40-43). This default-deny is the strongest part of the design.

**Server with the service role.** The pattern is consistent and good: `begin_x` under the person's session (the database checks and returns the `org_id`), the vendor call, then `record_x` with the service role carrying ids the database returned (e.g. `lib/cases/actions.ts:375-409`, `lib/cases/dossier-actions.ts:44-53`). Where the service role reads a table it filters by `context.firm.id` (`lib/team/actions.ts:140-145`, `lib/finance/document-actions.ts:110-115`).

**Page by token.** The server action calls PostgREST as `anon` (`lib/cases/client-link-actions.ts:130`); each `client_link_*` function hashes the token (`client_link_by_token`, 0022_cases.sql:1999), checks revoked, expired and that the person is still a party (`client_link_for_writer`, 0022:2024). Tokens are 32 random bytes (`lib/cases/actions.ts:548`), stored only as SHA-256. Anonymous writes carry their own limits in SQL (`vacancy_apply_reserve`, 0324_hiring.sql:359: 60 files an hour per firm). One layer, in the right place.

**Where it is redundant**

- 322 exposed functions receive `target_org` from the caller and then prove the caller belongs to it, although a person belongs to exactly one firm (`memberships_one_firm_per_person_idx`, 0000_init.sql:141). `current_org_id()` exists (0000:238) and no code calls it.
- 437 backend-only functions re-check `auth.role() = 'service_role'` in the body after the grant was already revoked (e.g. `account_asks_owed`, 0351:348).
- Guard chains re-run the same lookup: `finance_write_refusal` (0126:111) calls `finance_level` (which calls `is_org_member`, `is_impersonated`, `decides_for_firm`), then `is_org_member` and `is_impersonated` again. `firm_pulse` (0388:10) calls five functions that each check membership.
- The support-session fence is triple: 268 function bodies call `is_impersonated()`, 231 statement triggers repeat it, and 52 TypeScript call sites check the cookie (`isSupportVisit`, `lib/whatsapp/session.ts:21`).
- About 2,261 lines of guard boilerplate across function bodies (pattern count, approximate).

**Where it is thin**

- The operator (finding 1 below).
- `isSupportVisit()` reads a cookie the visitor controls (`packages/auth/src/config.ts:19-23` says so: the marker "carries no authority"). In 11 files it is the only support-visit check before work done with the service role (e.g. `lib/tasks/actions.ts:287-295`). The database fence does not cover that work. Only an operator who already passed the second factor can be in that position, so the exposure is small; it is still a fence that exists in one layer only.
- `audit_events_insert_member` (0001_audit.sql:42) lets any member insert any event for their firm with their own id. Nothing can be changed or deleted, but an entry can be invented.

## 4. Question 2: the samples

**Twenty exposed functions** (every 35th of the 709, by name), latest definition read in full: `add_task_comment`, `admin_remove_court_note`, `approve_filing_batch`, `begin_plan_change`, `case_residence`, `client_link_signatures`, `create_import_batch`, `export_marketing_segment`, `firm_content_pulse`, `firm_money_statements`, `firm_tasks_done`, `leave_firm`, `pax_clause_proposal`, `publish_consent_term`, `remove_firm_member`, `reserve_payroll_upload`, `save_finance_accountant`, `set_ai_task_autonomy`, `set_member_function`, `track_product_event`. **All 20 validate the caller** against the firm argument, the record's own firm, the token, or the operator flag. Record-based ones load the row first and test `is_org_member(row.org_id)` (e.g. `add_task_comment`, 0320_tasks.sql; `export_marketing_segment`, 0362).

**Whole-surface scan.** 112 of the 708 exposed definer bodies contain no direct caller check; 96 reach one through a helper within three calls (`case_for_writer`, `firm_brand_guard`, `site_guard`, `attendant_guard`, `finance_write_refusal`, `client_link_for_writer`, `pax_link_by_token`). The 16 left were read one by one: reference or pure helpers (`wa_window_open`, `court_calendar`, `import_limits`, `comarca_of`, `firm_message_problem`), public by design (`verify_document`, `vacancy_*`), and two minor leaks: `file_is_receipt(uuid)` (0156:76) answers for any firm's file id (one bit, ids are random) and `validate_coupon` (0004:482) lets any signed-in account probe coupon codes without a limit. Neither crosses firm data.

**Service role, 24 uses in 12 files:** `lib/cases/actions.ts:395`, `dossier-actions.ts:39`, `prefill-actions.ts:41`, `rule-actions.ts:88` and `:169`, `lib/firm/clear-data-actions.ts:27` and `:47`, `lib/team/actions.ts:102`, `:136`, `:180`, `lib/tasks/actions.ts:295`, `lib/publications/actions.ts:115`, `lib/hearings/calendar-actions.ts:110`, `lib/finance/document-actions.ts:60`, `:106`, `:174`, `lib/signatures/actions.ts:404`, `:412`, `:434`, `:481`, `lib/conversations/meeting-actions.ts:73`, `:90`, `:111`, `:190`. **All bind the firm from `getMemberContext()` or from a row a session RPC returned; none takes the firm from the request.** `lib/team/actions.ts:186` reads `team_people` by file id with no firm filter, but only to decide not to delete, and the delete runs under the person's session.

## 5. Findings

### F1. The operator role is not fenced by the second factor (real weakness)

- 43 volatile functions are operator-only; 37 never reach `require_aal2()`/`is_aal2()`: `set_user_superadmin` (0001_audit.sql:549, grants the platform role), `admin_delete_account`, `set_org_plan`, `grant_entitlement`, `publish_prompt_version`, `admin_publish_module_version`, `publish_consent_term`, `admin_set_autonomy_hold` and 29 more. The six that do are recent (`admin_set_firm_module`, `admin_set_test_firm`...).
- 12 tables are writable straight through the table API by a policy `for all using (is_superadmin())` with no second factor, no support guard and, for most, no audit trigger: `platform_settings`, `plans`, `subscriptions`, `invoices`, `coupons`, `modules`, `subscription_modules`, `announcements`, `help_*`, `blog_*` (0002_platform.sql:60, 0004, 0008). No restrictive policy exists anywhere (0 `as restrictive`).
- `requireSuperadmin()` (`lib/admin/session.ts:20`) checks the flag only; behind it `resetUserMfa` removes any account's second factor with the service role and `setUserBanned` bans (`admin/escritorios/actions.ts:48-100`), audited afterwards by a best-effort insert.
- 61 tables carry a select policy for the operator across every firm.
- Meanwhile 151 of the 379 firm-side write functions do require the second factor. The comment at 0000_init.sql:258 states the rule ("a stolen password alone must not be enough"); the role that reads every firm is where it is not applied. The middleware asks for the step-up only when the account has a factor enrolled (`packages/auth/src/middleware.ts:66-69`), and PostgREST accepts a password-only token directly. Whether the auth server forces operators to enrol a factor: not verified.

### F2. Identity is re-derived over the network on every request (design)

Each server request (a page or any server action) does: `auth.getUser()` in the middleware (`packages/auth/src/middleware.ts:56`), `auth.getUser()` again in `getMemberContext` (`context.ts:87`), three parallel reads (`memberships` with two embedded tables, `profiles`, `product_modules`) and then `org_entitlements`. That is 2 calls to the auth server and 4 to PostgREST in 4 sequential hops between São Paulo and Virginia: an estimated 480 to 880 ms at the 120 to 220 ms per round trip of host-facts.md, before the page asks its first question. Measured: `memberships` 20,004 calls, `profiles` 22,504, `product_modules` 14,691, `org_entitlements` 18,707 calls at 112 ms: 75,906 requests, 24% of the 313,044 signed-in database requests, and 2,655 s, 7.2% of signed-in database time. `getClaims` or a local JWT check is used nowhere (0 hits). The cost recurs at any host size; a São Paulo database shortens the hops and removes none.

### F3. The exposed surface is 30 times what the browser uses (design)

732 functions are reachable from the internet with a token, 46 of them with the public key alone. Files that use the browser client: 65, calling 22 distinct RPCs (seven pulses, the operator consoles, a few settings) and 25 tables. 491 exposed definer functions were never called as `authenticated` in seven weeks. Each exposed function is a public endpoint that must validate arbitrary arguments forever, needs its own refusal test, and is compiled per database connection on first use (host-facts.md: 18 MB per connection after the home). Because the fence is per function, a screen's 25 reads cannot share a transaction or a connection.

### F4. Policies and read functions call a definer function per row (design; cheap today)

No policy uses the initplan form. `using (public.is_org_member(org_id))` (167 policies) runs one query on `memberships` per row returned; `finance_reads(org_id)` (30 policies) runs a chain of five functions and four queries per row (0126:74-101). 106 function bodies filter with `is_org_member(alias.org_id)` in a `where` (e.g. `case_residence`, 0294). Evidence of the pattern: `memberships` (5 rows) had 6,591 sequential scans in one hour; the 5-row `memberships` read averages 19.9 ms. With 30 cases this is noise; with 10,000 rows in a list it is tens of thousands of nested calls per query. Definer SQL functions are never inlined by Postgres.

### F5. 231 triggers to say one thing

`guard_impersonation_readonly` (0009_impersonation.sql:94) is attached per table, by hand, in each migration (the header says "a new table gets its trigger in its own migration"). Every write statement of the clock (1.22 million service requests) fires it for nothing. A support session can be opened as a read-only transaction once.

### F6. Smaller ones

- Audit from TypeScript (38 sites) is a `getUser` plus an insert after the fact; it can be lost and can be forged (F in section 3). 422 functions already do it atomically in SQL.
- The support cookie is the only fence in 11 service-role files.
- `file_is_receipt`, `validate_coupon` (section 4).
- 1,148 backend-only functions are definer although `service_role` bypasses RLS and holds every table grant (0000:45); only the vault needs it (`connection_secrets` is revoked even from `service_role`, 0017:175).

## 6. Question 3: cost per request of the checks

| Cost | Size | Kind |
|---|---|---|
| Identity bootstrap | 6 network calls, 4 hops, about 140 ms of database time (sum of the four means) | design |
| One HTTP request, one transaction, one pooled connection per check-and-read | 25 for the home | design |
| In-function membership check | 1 to 6 nested calls (mean 1.5 call sites), sub-millisecond when warm | negligible |
| Per-row policy function | linear in rows returned | design, small today |
| Impersonation trigger | one nested call per write statement on 231 tables | small |
| Memory: every guard helper compiled and planned per connection | part of the 18 MB per connection | host makes it hurt |

The membership check itself is not what is slow. The model around it is.

## 7. Question 5: simpler models

| Model | What it removes | What it costs |
|---|---|---|
| A. Firm, role and function as token claims (an auth hook) and one `current_firm()` | the `target_org` argument of 322 functions, the `memberships` lookup in 349 bodies, per-row policy calls (`org_id = (select current_firm())`), 4 of the 6 bootstrap calls | a removed member keeps access until the token is refreshed (up to its lifetime): needs a short lifetime or a revocation check on writes; surface stays at 732 |
| B. RLS as the single fence, read functions as security invoker | the checks in 261 read functions; SQL reads become inlinable; one generated isolation test replaces hundreds | definer reads that hide columns (`profiles`, `team_people` CPF) need views or column grants; writes still need definer functions |
| C. Database reached by the server only (direct Postgres through a pooler), the firm set per transaction, RLS kept | the public surface (732 to about 10), PostgREST's hop per read, the 437 role re-checks, the anon functions as public endpoints, the bootstrap | the browser pulses need a path (a handful of exposed functions, or the server); trust moves to the server, which is why RLS stays under it |

## 8. As if starting over

**Model: C over B.** The server verifies the session token locally (no network), opens one transaction per request on a pooled connection as a non-owner role, and sets `app.user`, `app.firm`, `app.role`, `app.aal`, `app.support` with `set local`. Every firm table carries one generated policy, `org_id = (select current_firm())`, for all commands. If the server forgets to set the firm, the answer is zero rows. Reads are plain SQL from TypeScript under RLS, a screen in one transaction. Writes that must be atomic with their audit event stay as database functions, with no caller argument for the firm. A support session is `set transaction read only`. The operator is a separate database role reached only with `app.aal = 'aal2'`. Pages by token go through the server, which resolves the token to (firm, case, person) and sets a `client` scope; nothing is granted to `anon`. Membership is cached per session and revoked through a version counter read with the first query. Exposed to the browser: the pulses only.

**What it removes (estimates from the counts above):** about 720 of 732 public endpoints; about 349 in-body membership checks and 2,261 guard lines; 231 triggers; 437 role re-checks; 322 firm arguments; 6 identity calls per request down to 0 or 1; per-row policy calls down to one initplan per query; hundreds of hand-written refusal tests replaced by one generated catalog test over two firms.

**Keep exactly as built:** default-deny privileges and the catalog test that scans them (`packages/db/tests/0012_grants_catalog_scan.test.sql`); the vault (`packages/connectors`, 0017, 0041, 0263, 0264: no table grant even to the service role, a purpose on every open, credential names refused in SQL and TypeScript); audit in the same transaction; `actor_type` derived by trigger (0001:70); the support fence that never expires; tokens stored as hashes; begin-under-the-person, record-by-the-backend around every vendor call; `search_path` on every definer function (1,856 of 1,856); file bytes behind signed URLs with no storage policy; two firms in every test.

**Invariants a redesign must keep, each checkable by a test**

1. For every table with a firm column, a session of firm A reads zero rows and changes zero rows of firm B (generated from the catalog, two firms).
2. No table without RLS; no privilege of a browser role outside a reviewed allowlist.
3. A person belongs to at most one firm; a passenger never has an account.
4. Every act that changes who has access, approves in the firm's name, opens a custody, exports or erases a person's data, or belongs to the operator is refused to a session without the second factor.
5. A support session writes nothing, live or expired, and what it reads is stamped `support`.
6. No API role can select `connection_secrets`; a secret opens only with a declared purpose that is recorded; no column or key named as a lawyer's credential can be created outside the two custodies; a custody ends when the lawyer leaves.
7. Every mutation and its audit event commit together; audit rows are never updated or deleted; no session can write an event it did not cause.
8. A token is stored only as a hash; a revoked or expired token reads and writes nothing; a token reaches only its own case and person; anonymous writes are limited in the database.
9. The service credential is never in a browser bundle or an AI tool, and no service-role write takes the firm from request input.
10. Consent text is frozen per version; each person's export and erasure is recorded; retention runs from data; no personal data in logs.
11. The backup never contains the vault.

## 9. Design versus host

Design (recurs at any size): F1, F2, F3, the per-function transaction, per-row policy calls, the forgeable audit insert. Host only: the absolute milliseconds of small reads (a 5-row table at 19.9 ms).

## 10. Not verified, or another dimension's

- Whether the auth server forces a second factor on operator accounts, and the token lifetime.
- Whether the installed auth client answers the assurance level without a network call.
- "The service role is never handed to an AI tool": not checked.
- The middleware still carries the previous product's coupon, currency and attribution cookies (`middleware.ts:131-200`): residue.
- `track_product_event` accepts only two `upsell.*` events (0007) and cost 413 s: residue.
- `firm_content_pulse` (0389) tests `to_regclass` and runs dynamic SQL on every poll: database functions.
- `firm-files-copy` doubles every stored file: infrastructure.

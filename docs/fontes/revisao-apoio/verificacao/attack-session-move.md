# attack-session-move · second red team for identity and the move

Read on 2026-12-08. The repository was read only (the work tree holds other sessions' edits in four files of `content-art`, none in what is judged here). Web: only supabase.com (docs, changelog, blog) and postgresql.org/docs. Helper script of this verdict: `attack-session-move.callers.mjs` in this folder (it reads the migrations and writes nothing).

Paths are under `C:/AppsProjects/one` unless they start with REVIEW.

## Verdict

The intent of the three rewritten parts is sound and most of it can be built, but the text is not ready for the owner as written. Followed to the letter, the night would:

1. leave the new project able to send messages from the web host at the first page view, before the workers start and before any "declared first write";
2. either carry the freeze into the new project or have nothing that closes it, a path the rehearsals as designed never walk;
3. restore no trigger on `auth.users` and `auth.sessions`, with no gate that looks at triggers, so every account created after the move has no profile;
4. offer "people enrol again" as the fallback for second factors that do not carry, which is impossible while the restored verified factor exists.

On identity: `my_viewer()`'s session check does not refuse a banned account (the vendor's page says so), the middleware's second-factor gate reads "enrolled" from an unsigned cookie today and after the change, and the fence in the database leaves the app's own flag checks standing in front of the service role.

## 1. The middleware today, and what local verification changes

Every use of the auth server's answer (`apps/web/src/middleware.ts`, `packages/auth/src/middleware.ts`):

| Use | Where | With `getClaims` |
|---|---|---|
| Cookie refresh | `packages/auth/src/middleware.ts:54-56` (`getUser` goes through `getSession`, which refreshes within 90 s of expiry and writes through `setAll`, lines 45-49) | Works: `getClaims()` with no argument calls `getSession()` first (`node_modules/@supabase/auth-js/src/GoTrueClient.ts:6298`), same refresh, same cookie write |
| Is there a person | `middleware.ts:267, 274, 279` | Works from the verified claims |
| Second-factor gate | `packages/auth/src/middleware.ts:66-70`, used at `middleware.ts:267` | Unchanged, and that is the problem: `getAuthenticatorAssuranceLevel()` with no token reads `session.user.factors` from the cookie (`GoTrueClient.ts:5933`), never from the auth server; `getUser` does not write its answer back (`:3115-3137`). The cookie is not httpOnly (`node_modules/@supabase/ssr/dist/main/utils/constants.js:7`; `packages/auth/src/config.ts:19-23` says so) and its `user` part is not signed |
| Skip of the gate in a support visit | `packages/auth/src/middleware.ts:37, 67` (presence of the cookie `one-impersonating`) and `apps/web/src/lib/firm/gate.ts:44-48` | The design replaces it with `is_impersonated()`: right. It is one Data API call per request during a visit, so the "0 round trips" budget does not hold inside a visit |
| Support visit ended or expired | `middleware.ts:217-251` (`!user || !marker`) | A visit's session revoked elsewhere is not seen until its token expires; the database fence (`is_impersonated()`, `0009_impersonation.sql:56-68`) never lifts, so nothing opens |
| Redirects | `middleware.ts:262, 270, 276, 282` | Work |

What a deleted, banned or signed-out person still sees between item 0.9 and phase 1:

- **Pages.** The middleware lets them through. `getMemberContext` (`apps/web/src/lib/member/context.ts:82-88`) still calls `getUser`, gets nothing and returns null. The dashboard layout then skips the gate and draws the shell with a null viewer (`apps/web/src/app/(dashboard)/layout.tsx:39-54`), each page its "unavailable" state. No data, and no sign-in page either: `_removeSession` cannot clear a cookie from a server component (`packages/auth/src/server.ts:34-41`), so the person sees "unavailable" until the token is within 90 s of expiry, when the middleware's refresh is refused and the cookie is cleared. Up to the token's life (one hour by default).
- **Server actions that never call `getUser` or `getMemberContext`.** Of 127 files with `"use server"`, 19 call neither. At least four of those use the session client for RPCs only: `apps/web/src/lib/member/actions.ts:18-22`, `apps/web/src/lib/firm/whatsapp-actions.ts:10`, `apps/web/src/lib/publications/djen-watch-actions.ts:13`, `apps/web/src/app/(dashboard)/settings/billing/actions-usage.ts:11`. Today the middleware's `getUser` stops a signed-out token before them; after 0.9 they run under it until it expires. So "the server context keeps getUser" does not close the window for every route.
- **What that adds in reach: nothing beyond today.** The same token is accepted by the Data API from any client until it expires, today and after phase 1 ("other API calls still accept the token until `exp`", supabase.com/docs/guides/auth/managing-user-data). The design's sentence for phase 1 ("refused at the next request") is true only of requests that pass through the server context.
- **Pages by token and webhooks.** They use no session (`middleware.ts:27-73`), so nothing changes for them. One condition: an expired cookie plus a silent auth server must not turn a public page into the "could not be confirmed" page (section 9).
- **A banned account.** Section 3.

Count corrected: `await getMemberContext()` appears 414 times in 152 tracked files of `apps/web/src` today. The design says 410.

## 2. `getClaims` as installed (`@supabase/auth-js` 2.110.0, `@supabase/ssr` 0.7.0)

- With no token argument it calls `getSession()` (`GoTrueClient.ts:6298`). A session within 90 s of expiry is refreshed first (`:2963-2965`, `:3007`). The refresh retries inside the library on a network error or an abort, with the same token, with back-off, for up to 30 s (`:4634-4657`; `AUTO_REFRESH_TICK_DURATION_MS`, `lib/constants.ts:4`). It has no timeout of its own: a deadline is a custom `fetch`, and an aborted fetch counts as retryable.
- A network failure of the refresh keeps the session; only a non-retryable failure removes it (`:4959-4980`). If the access token has really expired the answer is `{ data: null, error }` with a retryable fetch error (`:3018-3031`). So outcome 3 ("expired, the refresh did not answer") can be told from outcome 2 by the error's class. It can be built.
- Embedded keys: `options.jwks` exists and is looked at first (`:6285`, `:6170-6175`).
- **An unknown key id is not "signed out".** `fetchJwk` fetches `/.well-known/jwks.json` (`:6186-6198`), and when the id is still unknown `getClaims` falls back to `getUser(token)` (`:6322-6332`): two network calls per request, which anybody can provoke with a made-up `kid`. The design's outcome 2 needs a wrapper of ONE's own that reads the header first.
- **A token signed with the legacy shared secret** (`alg` starting with `HS`, or no `kid`): `signingKey` is null and `getClaims` calls `getUser(token)` on every call (`:6322-6332`), then returns the claims. No error, no local check, embedded keys ignored. If the production project has not rotated to its asymmetric key, item 0.9 changes nothing there: still two auth calls per request.
- So "three outcomes, never mixed" can be built only with a wrapper, and it needs a fourth path: a token whose algorithm is symmetric is verified over the network, and its failure to answer is "could not be confirmed", never "signed out". A strict reading of "invalid or unknown key means signed out" on a project that still signs HS256 signs everybody out at the deploy.
- **The premise about the refresh is not what the vendor documents.** supabase.com/docs/guides/auth/sessions: a refresh token may be reused within 10 seconds, and also "If the parent of the currently active refresh token for the user's session is being used ... the active token will be returned". A refresh whose answer was lost is that case, so an abort at 2 s does not by itself end the session. Reuse outside both exceptions does: "the whole session is regarded as terminated". Keep the test (auth delayed 3 s and 15 s), drop the claim, and choose the deadline from the function's time limit.
- **The key production signs with is not known.** REVIEW/measured-extra.md: "Whether today's access tokens are already signed with the ES256 key was not checked". The vendor (supabase.com/docs/guides/auth/signing-keys): a standby key is published, but "Supabase Auth does not use this key to create new JWTs" until "Rotate keys". One published ES256 key is consistent with both states. The design reads the `alg` (item 0.1) but has no step, and no row in section 8, for rotating on the current production project, which is where item 0.9 ships. Same page: the anon and service keys "are also valid JSON Web Tokens" signed by the legacy secret and must be disabled before it is revoked. So: rotate, never revoke, on a project whose two keys are the legacy ones.
- Embedded keys do not refresh ("Copied keys never refresh", same page): a revoked key stays trusted until a deploy removes it, and on the night the new project's keys are a different set (section 6d).

## 3. `my_viewer()` and `auth.sessions`

- The claim is `session_id` (the vendor's sessions page; `0009_impersonation.sql:64` already reads it).
- **Can a definer function owned by `postgres` read `auth.sessions`?** No applied example reads that table. Applied examples for the schema: `firm_team` reads `auth.mfa_factors` and `auth.users` (`0003_firm_team.sql:388, 392`), also `0012_admin.sql:181, 396` and `0069_partners.sql:742`. On `auth.sessions` only a trigger exists (`0001_audit.sql:542-546`), which proves the TRIGGER privilege, not SELECT. The vendor recommends the very check ("validate the `session_id` claim against the `auth.sessions` table") and its 2025 restriction of the schema does not mention reads (supabase.com/changelog/34270-restricting-access-on-auth-storage-and-realtime-schemas-on-april-21-2025). Unverified until `select has_table_privilege('postgres', 'auth.sessions', 'select')` is run on the hosted project.
- **Cost.** A primary-key read inside a call that is made anyway. No extra round trip.
- **It does not cover a ban.** supabase.com/docs/guides/auth/managing-user-data: "A temporary ban only blocks sign-in for its duration and does not revoke existing sessions." ONE's ban is exactly that call (`apps/web/src/app/(dashboard)/admin/escritorios/actions.ts:59`). The session row stays, so `my_viewer()` as described lets a banned person through until the token expires. Fix: `my_viewer()` also reads `auth.users.banned_until` (one more primary-key read), or `setUserBanned` deletes the person's rows of `auth.sessions` in the same act.
- **The test stand-ins** sign people in with `sub`, `role` and `aal` only (351 pgTAP files set claims; `apps/web/src/lib/testing/embedded-db.ts:120-156` has no session). The check must fail closed on a missing claim in production, so the stand-in has to mint a session row and the claim: a cost of the phase 1 item that is not named.

## 4. The operator's fence

`is_superadmin()` has one definition (`0000_init.sql:221-229`), flag only. Its callers, by latest definition (the script in this folder): **82 functions and 70 policies**.

- 68 functions refuse a non-operator (the `admin_*` family, `set_user_superadmin`, `set_org_plan`, `grant_entitlement`, `publish_prompt_version`, `admin_delete_account`, `guard_superadmin_flag`): an AAL1 operator is refused. Intended.
- 3 accept the backend too (`rollup_product_events` 0007:290, `reprice_ai_spend` and `admin_ai_spend_overview`, 0014:166, 203 and 0043:352): unchanged for a job, because with no session `is_superadmin()` is already false today (`auth.uid()` is null). The new body must keep answering false, not null, with no token.
- 9 are "member or operator" (`firm_team`, `org_entitlements`, `org_has_entitlement`, `firm_has_module`, `partner_team`, `firm_partners`, `firm_partner_counts`, `firm_partnership_facts`, `firm_referable_areas`): the operator at AAL1 loses the reads of firms that are not theirs. Intended.
- 2 others: `guard_organization_delete` (0000:420) and `second_factor_required` (0069:260-285).
- 70 policies, 33 of them `is_superadmin()` alone, 12 `for all` (the audit's 12). Among them `audit_events_insert_member` (0001:42-47): an operator's event with no firm is refused at AAL1, silently, because `recordAudit` never throws (`apps/web/src/lib/audit.ts:4-11`).

The people:

- **No factor yet.** `second_factor_required()` through `superadmin_flag()` still says yes. The gate reads the flag from the person's own profile row (policy `profiles_select_own`, 0000:440-442; `context.ts:97, 124`), so it still knows the operator and sends them to `/settings/security` (`apps/web/src/lib/firm/gate-rules.ts:77-88`). That page reads only `access_events` under its own-row policy and talks to the auth server from the browser (`settings/security/components/*`, `lib/security/second-factor.ts:24-45`). Enrolment works. Holds.
- **A factor, at AAL1.** The middleware sends them to `/auth/two-factor`; the database refuses. Holds.
- **Inside a visit.** The visit's session is the visited person's, minted at AAL1, and a superadmin cannot be visited (`apps/web/src/lib/impersonation-actions.ts:85-92`), so `is_superadmin()` is false in it before and after. The operator's own session is asked for AAL2 at the start (`:66-73`) and is the one that calls `admin_support_access_for` and writes the two audit events (`:96, 177, 235`). The read-only guard is `is_impersonated()` (0009:95-110), untouched. Holds.
- **pgTAP.** 13 files sign an operator in and never say `aal2` (0001, 0004, 0005, 0006, 0007, 0008, 0009, 0013, 0015, 0016, 0019, 0212, 0372): the design's 13 is confirmed. One more changes meaning without failing: `0010_impersonation_fence.test.sql:126-131` signs an operator's visit in with no `aal` and expects `not_authorized` from `set_user_superadmin`; after the fence it is refused for the level, so the assertion stops proving the visit's fence. Give it `aal2`.

**What the fence in the database does not reach: the app's own flag checks in front of the service role.**

- `requireSuperadmin()` reads the flag column and no level (`apps/web/src/lib/admin/session.ts:20-29`). Behind it, with the service role: `setUserBanned` (`admin/escritorios/actions.ts:48-60`), `resetUserMfa` (`:75-95`), the storage purge of a deleted account (`:199-216, 263`), a lead reopened (`admin/leads/actions.ts:212`).
- `isCallerSuperadmin()` the same (`admin/backups/actions.ts:9-17`). Behind it `triggerBackup` and `getBackupFiles`, which signs one-hour addresses for every archive of the `backups` bucket (`:39-55`): every table of every firm.
- A server action is a public endpoint, the gate lives in a layout, and the middleware's gate reads an editable cookie (section 1). So a stolen operator password reaches those acts at AAL1 after item 0.7 exactly as before. The design names "the two helpers" in three words inside item 0.9, and 0.7's generated test covers database functions and tables only.

Two smaller things:

- `guard_superadmin_flag` gains nothing from the flag-only answer. Its only path for a person is `set_user_superadmin`, which asks `is_superadmin()` first, and with no session it returns before the check (0000:374-376). Leave it on `is_superadmin()` so the second fence asks AAL2 too.
- Section 8 row 4 asks the owner to confirm "recovery codes". ONE has none (no occurrence in `apps/web/src`, `packages` or the catalog) and the vendor's MFA guide offers none. What exists is a second enrolled factor, or a second operator.

The break-glass: the admin API that `resetUserMfa` already uses (`auth.admin.mfa.deleteFactor`) is the supported path and needs only the service key. Whether `postgres` may delete from `auth.mfa_factors` on the platform is not stated by any page read.

## 5. Audit in three deploys

- Today a member inserts any action, entity and metadata for their own firm: the policy (0001:42-47) checks only the actor and the membership.
- The actions the app records through `recordAudit`: 48 distinct, 41 of them `admin.*`, 7 of a firm (`subscription.*` four, `kit.checkout_started`, `whatsapp.message_flagged_sent`, `whatsapp.message_flagged_scheduled`).
- "Membership or operator at AAL2 checked, the action from a closed list" as written still lets a member of any role record `admin.user.banned`, or `subscription.cancellation_scheduled`, for their own firm and any entity. The list has to bind three things:
  - the action to who may record it (`admin.*` only the operator at AAL2 outside a visit; `subscription.*` and `kit.*` only who manages the firm, as `requireOrgManager` does);
  - the entity's type to the action;
  - the entity to the firm, or to `auth.uid()` for a person's own.
  Metadata capped in size. What cannot be bound (that the act happened) is closed only when the event is written by the function that does the act, which is what step 3 does for the operator console.
- The revoke of step 3 breaks no database function: of the functions that insert into `audit_events`, 422 are definer and none is invoker (script).
- "Seven days with no direct insert seen" names no way of seeing. The stamp trigger (0001:71-91) can tell: inside the definer function `current_user` is the owner, in a direct insert it is `authenticated`.

## 6. The night

### (a) The freeze

"The `pgrst.db_pre_request` configuration only works with the Data API (PostgREST). It does not work with Realtime, Storage, or other Supabase products"; "The function now runs before every Data API request" (supabase.com/docs/guides/api/securing-your-api).

| Writer of the old database | Stopped? |
|---|---|
| Data API: browsers, the web host's session and service clients, `soon()`, the fallback rounds | Yes |
| Auth server (sign-in, refresh, sign-up, password change, factor enrolment) | No. It also writes `public`: `on_auth_user_created` inserts `profiles` (0000:532-535), `on_auth_session_created` inserts `access_events` (0001:542-546) |
| Storage API (an avatar uploaded with the person's token under 0002:217-219; a signed upload address issued before the freeze) | No |
| Direct connections: the worker (stopped in step 1), `runBackup` from the operator console (`packages/backup/src/index.ts:44-50`), the migration runner of any session (`scripts/remote-db-gate.mjs:136-193`) | No |

"This one reversible statement is the write freeze" is true of the Data API only. A password changed, an account created or a migration applied by another session after the dump is lost in the move without a word. The alternative "the API role set to no login" touches a reserved role and is not documented: unverified, and if it were accepted a roles dump would carry it.

What the webhooks answer while frozen: Meta's and Asaas's routes answer 500 or 503 (`api/webhooks/whatsapp/route.ts:66-68`, `[provider]/route.ts:1023, 1068`). The two signature routes answer 403: the lookup's error is ignored and a missing row is "refused" (`api/webhooks/d4sign/route.ts:71-78`, `zapsign/route.ts:39-41`). OpenWA's route answers 200 even when events failed (`openwa/route.ts:31-39`); OpenWA is stopped in step 1.

### (b) The documented way

supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore: three dumps (`--role-only`, the schema, `--data-only --use-copy`), restored in one transaction with `SET session_replication_role = replica` for the data. The data carries the rows of `auth` and `storage`; their DDL is the new project's own. "If you have modified the `auth` and `storage` schemas in your old project, such as adding triggers ... you have to restore them separately." Since April 2025 a project refuses the creation of tables and functions in those schemas and any write to `auth.schema_migrations` and `storage.migrations` (the changelog entry above).

So "dump with the `auth` schema, then restore" cannot be a plain `pg_dump` that includes those schemas. And ONE has modified them: two triggers (above) and four policies on `storage.objects` (`0002_platform.sql:213-228`). None is carried by the documented dump, and the gate of step 5 compares grants, default privileges, RLS flags, policies, role settings and extensions: not triggers. Without `on_auth_user_created` every account created after the move has no profile.

- Extensions: the old project has citext, pg_stat_statements, pgcrypto, uuid-ossp and supabase_vault (REVIEW/db/extensions.json); only citext is ONE's (0000:50). Compare names, not versions.
- Roles' passwords: no login role of ONE's exists today.
- The vault extension: installed, unused (no migration names `vault.` or `pgsodium`), so its root key need not be copied.
- Encrypted second-factor secrets: no page read says how the hosted auth server stores them or whether they open in another project. The design proves it in the rehearsal and on the night, which is right. Its fallback is not: "A user has to have an `aal2` authenticator level in order to unenroll a `verified` factor" (supabase.com/docs/reference/javascript/auth-mfa-unenroll). A restored factor that does not verify keeps its owner at `/auth/two-factor` for ever; nobody can "enrol again". The fallback has to be: delete every restored factor before opening, and the gate then asks for a new one.
- Sessions and refresh tokens come in the data. A refresh token is a row, not a signature, so the old ones are valid on the new project; people sign in again only because the cookie's name carries the project (`packages/auth/src/config.ts:30-39`). Empty `auth.sessions` and `auth.refresh_tokens` on the new project.

### (c) The default-privileges step

Lines 40 to 43 of `0000_init.sql` revoke; 45 to 47 grant to `service_role` (the design says 40 to 47 revoke).

- Line 43 does nothing by itself: "you cannot revoke privileges per-schema if they are granted globally" (postgresql.org/docs/17/sql-alterdefaultprivileges.html, whose own example is this statement).
- pg_dump writes each object's privileges as the difference from the built-in default and restores default privileges after the objects, so what the target's defaults add at creation is never taken back. Lines 40 to 42 before the restore are therefore **needed** (if the new project is of the generation that grants to the API roles) and never harmful.
- Lines 45 to 47 before the restore are **harmful for one table**: `connection_secrets`, the only object a migration took from `service_role` (`0017_connections.sql:175`; pgTAP `0012_grants_catalog_scan.test.sql:186-189` asserts it). It would come back with every privilege for the service role. The gate of step 5 would show it as a difference, at night.

The mechanism is from pg_dump's behaviour, not from a page. One restore on a throwaway project and `has_table_privilege('service_role', 'public.connection_secrets', 'select')` settles it.

### (d) What holds the old address or keys, beyond the design's list

- The public keys embedded in the middleware (item 0.9). A new project has other keys; with the strict outcome 2 everybody who signs in on the night is signed out again.
- The pipeline's own database addresses (GitHub secrets since item 0.3), the nightly dump's timer on the VPS, the metrics address the alert path reads, `DATABASE_URL` (the pooler's host carries the region and its user the project).
- Data API settings (exposed schemas, max rows, pool) and Storage settings are platform settings, not role settings: not in the gate.
- Each bucket's `public` flag and size limit (rows of `storage.buckets`): compare them; a count of objects does not.
- Google sign-in's redirect address must be added, not changed, or the rollback loses Google sign-in.
- Auth e-mails already sent (a confirmation, a password reset) point at the old project, and their flow's verifier sits in a cookie named after it (`apps/web/src/app/auth/callback/route.ts:28-33`): dead after the move. One line of the notice.
- `jsonb` columns: the search is of text columns; `record_versions.data` and `auth.users.raw_user_meta_data` hold avatar addresses too. History may stay; decide per column.
- Docker reads `env_file` when a container is created (`apps/web/clock/compose.yml`: the four containers share `relogio.env` today), so step 7 must recreate the containers. From Docker's behaviour, not verified today.

Not affected (checked): vendors' webhooks, the calendar and PSC callbacks (the app's address); the extension (no project address in `apps/web/extension`); the firms' published sites (images copied as bytes, `apps/web/src/lib/site/site-work.ts:431-466`; avatars resolved through `profiles.avatar_url`, which the design rewrites).

### (e) Links by token

`${BRAND.siteUrl}/c/${token}` (`apps/web/src/lib/cases/actions.ts:558`, `advance-work.ts:797`, `conversations/agent-work.ts:1344, 2059, 2404`), the token kept as a SHA-256 (`0022_cases.sql:480, 2013`). Only the app's address, no key. They keep working. The same for an issued document's code: `verifyBaseUrl: BRAND.siteUrl` (`apps/web/src/lib/documents/issue.ts:31`, `packages/documents/src/codes.ts:27-28`).

### Files

"Every bucket listed with its object count" counts rows of `storage.objects`, which the data restore brings with or without the bytes. `files.sha256` exists (`0018_files_documents.sql:45, 61`): download each object from the new project and compare. Decide what happens to the 7,045 objects of `backups` (REVIEW/db/storage.json).

## 7. `VAULT_KEYS` and the sealed rows

The seal is AES-256-GCM with the additional data `one-vault/v1/<org id>/<connection id>` (`packages/connectors/src/crypto.ts:60, 80-81, 99`); the row keeps the key's version (`0017_connections.sql:146-155`). Two uuids that a dump and restore keep, and a key that lives outside the database. Nothing is bound to the project, the database or a regenerated id. The rows open on the new project with the same `VAULT_KEYS`.

Holds, on two conditions:

- the night's dump is not the nightly one "without the vault" nor the in-app backup (`packages/backup/src/tables.ts`: `connection_secrets` is never copied);
- since rehearsals never receive `VAULT_KEYS`, step 5 opens the tag of one sealed row per provider from the VPS.

## 8. Rollback inside the window

Writes the new project can receive before any "declared first write":

- **The web host's own rounds.** `sweepWhileUsed()` runs from the dashboard layout on any logged page (`apps/web/src/app/(dashboard)/layout.tsx:54`) and starts the sweeps when the stored `clock_beat` is older than fifteen minutes (`apps/web/src/lib/jobs/while-used.ts:24-36`). On the night the clock has been stopped since step 1, so the restored mark is stale by construction: the first page anybody opens on the repointed app claims work and sends, from Vercel, before step 7. Those sends are recorded only in the new database; after a rollback the old one sends them again.
- **Vendors' retries.** The webhook routes are the app's, so they succeed the moment step 6 is promoted. Step 8 ("re-enable the webhooks last") has no mechanism.
- **Sign-ins and the verification's own login** on the new auth server (rows of `auth.sessions`, and `access_events` once its trigger is back). Harmless to lose.

And the reverse: if the dump is taken from the frozen source with its roles, `ALTER ROLE authenticator SET pgrst.db_pre_request` may come with it, and the gate of step 5 demands "zero difference" in role settings, so the new project would be born refusing. The rehearsals load a dump of a live production, so they never meet this. Either way the text does not say how the new project is closed or opened.

One mechanism answers all of it: the new project is restored closed by the same pre-request function; Vercel and the VPS are repointed and the containers recreated while it refuses; one statement on the new project opens it. That statement is the declared first write and the end of the window. The checks of step 5 that call functions as `anon` and `authenticated` run by SQL (`set local role`), since the API refuses.

The old project after the window: its Auth and Storage still answer the old keys for 14 days (the freeze is the Data API's). The old service key reads every stored file through the Storage API. At the window's end disable the old project's keys; the data stays readable by SQL.

## 9. Anything else

- The middleware's second-factor gate depends on a cookie a client sets, against the design's own rule (section 1). Reads at AAL1 are open at the Data API anyway: no policy asks for the level (no `restrictive` policy and no policy naming `aal` in the migrations; 68 calls of `require_aal2()` in 37 files, all in functions). The honest sentence is that the gate is guidance. The fix inside the design: `my_viewer()` answers "owes the step-up" from the signed `aal` claim and `auth.mfa_factors`.
- Outcome 3 as "a page" has no meaning for a server action, an RSC fetch or the new GET handlers: answer 503 there, and never on a public path (a client's link opened in a browser with an expired firm cookie, while the auth server is silent, must still open).
- Rehearsal projects hold real people's rows and a live auth server with sign-ups on by default. Keep them closed by the pre-request function, turn sign-ups off, verify by SQL.

## What I could not verify, and what settles it

1. Whether the hosted auth server encrypts TOTP secrets with a key of the project: enrol on the source, restore, verify on the target (the design's rehearsal).
2. SELECT on `auth.sessions` for `postgres`: one `has_table_privilege` on the hosted project.
3. The `alg` of a production access token: read one header.
4. Whether `supabase db dump --role-only` writes `authenticator`'s `pgrst.*` settings: dump staging once after setting one.
5. pg_dump and the target's default privileges (6c): one restore on a throwaway project.
6. What Meta, Asaas, D4Sign, ZapSign and the panel do with a 5xx and a 403 (how long they retry, whether a queue pauses): the vendors' pages, outside what this task could read.
7. Whether OpenWA delivers, when started again, what arrived while it was stopped.
8. Whether a promoted earlier deployment on Vercel runs with its own environment values: the vendor's page.
9. Whether `ALTER ROLE authenticator NOLOGIN` is accepted on the platform.

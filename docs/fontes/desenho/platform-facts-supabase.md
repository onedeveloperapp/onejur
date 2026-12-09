# Platform facts: Supabase, Postgres, PostgREST (checked in the official docs on 2026-12-08)

Scope: the platform facts a redesign of ONE depends on. Every number below is from the page cited unless it is
labelled "computed" (arithmetic on doc numbers), "measured" (from host-facts.md / measured-extra.md / node_modules)
or "unverified" (no page settled it). Prices are in USD; monthly figures are the docs' own "~" approximations of
hourly billing. Pages were read through a fetch tool that summarises them: before the owner signs anything,
the two or three prices that matter (plan, compute, PITR) should be read once on the pricing page itself.

Status words: confirmed-in-docs (docs agree with what the audit or the designs assume), differs-from-audit
(they do not, or the docs add a constraint the designs miss), unverified.

## 0. Versions in the repository (measured, read-only)

| Package | Declared | Installed (package-lock / node_modules) |
|---|---|---|
| @supabase/supabase-js | ^2.50.0 (apps/web, packages/auth, audit, backup, onboarding) | 2.110.0 |
| @supabase/auth-js | transitive | 2.110.0 |
| @supabase/postgrest-js, realtime-js | transitive | 2.110.0 |
| @supabase/ssr | ^0.7.0 (packages/auth) | 0.7.0 (peer: supabase-js ^2.43.4) |
| postgres (postgres.js) | ^3.4.7 (packages/db, packages/backup) | 3.4.9 |
| drizzle-orm | ^0.45.2 (packages/db) | not checked |
| next | 15.5.18 | 15.5.18 |

- `getClaims(jwt?, { keys?, allowExpired?, jwks? })` exists in the installed auth-js 2.110.0
  (node_modules/@supabase/auth-js/dist/main/GoTrueClient.d.ts:2492; JWKS cached in memory for 10 minutes,
  lib/constants.js `JWKS_TTL`). @supabase/ssr 0.7.0 only wraps the supabase-js client with cookie storage, so
  `supabase.auth.getClaims()` is callable on the server client today. No upgrade is needed for local verification.
- Today the code calls `supabase.auth.getUser()` in packages/auth/src/middleware.ts:56 and packages/auth/src/server.ts:51
  (a network call to the auth server on every request).
- postgres.js 3.4.9 supports `prepare: false` (needed behind the transaction pooler) and LISTEN (needs session mode or direct).
- Binary Broadcast needs supabase-js >= 2.91.0: satisfied.
- Next 15: the docs note that a `proxy.ts` file is never called on Next.js 15 and earlier; ONE's `middleware.ts` is the right file name for 15.5.

## 1. Compute sizes, plan price, a second project

Source: https://supabase.com/docs/guides/platform/compute-and-disk , https://supabase.com/docs/guides/platform/manage-your-usage/compute , https://supabase.com/pricing , https://supabase.com/docs/guides/platform/billing-on-supabase

| Size | $/hour | ~$/month | CPU | RAM | Direct connections | Pooler max clients | Default pool size | Recommended max DB |
|---|---|---|---|---|---|---|---|---|
| Nano (Free only) | 0 | 0 | shared | up to 0.5 GB | 60 | 200 | 15 | 500 MB |
| Micro | 0.01344 | 10 | shared | 1 GB | 60 | 200 | 15 | 10 GB |
| Small | 0.0206 | 15 | shared | 2 GB | 90 | 400 | 15 | 50 GB |
| Medium | 0.0822 | 60 | shared | 4 GB | 120 | 600 | 15 | 100 GB |
| Large | 0.1517 | 110 | 2 dedicated vCPU | 8 GB | 160 | 800 | 20 | 200 GB |
| XL (for reference) | 0.2877 | 210 | 4 dedicated vCPU | 16 GB | 240 | 1,000 | 20 | 500 GB |

- Pro plan: from $25 a month per organization, includes $10 of compute credits (one Micro). Team: from $599.
  Compute is billed per project per hour; credits apply to compute only (not to branches or read replicas) and do not accumulate.
- Each extra project adds its own compute, in full. Docs' example: Pro + three Small = 25 + 45 - 10 = $60.
  Computed for ONE: Pro + production Small + development Micro = 25 + 15 + 10 - 10 = **$40 a month**;
  Pro + production Medium + development Micro = $85; a staging Micro adds $10.
- Plans cannot be mixed inside one organization. A development project can stay free only in a separate Free
  organization (Free: 2 active projects, paused after 7 days of low activity, restorable for up to 1 year).
- A paid organization cannot launch Nano; a Nano that came from Free is billed as Micro and is not resized
  automatically ("because of the downtime involved"). So upgrading the present organization to Pro changes the
  bill but NOT the 426 MB host until the compute size is changed by hand.
- Disk: 8 GB gp3 included per project, then $0.125/GB; 3,000 IOPS / 125 MB/s baseline on gp3. Disk cannot shrink.
- Included on Pro: 250 GB egress (then $0.09/GB), 100 GB storage, 100,000 MAU, 5 M Realtime messages, 500 Realtime peak connections, 7 days of logs.
- Downtime of a compute-size change: the docs imply a restart; the duration is not stated on the pages read (unverified).

Status: differs-from-audit in the detail. The infra auditor's "about US$60 a month" for the right-sized step is on
the high side for Small + Micro ($40 computed) and right for three Small. The audit's "2 GB instance" is Small at $15.
Design consequence: the money is small against the measured harm (a 9-hour stall). Small (2 GB, 90 direct connections)
is the floor for production; see section 11 for why Micro is still tight. At 50 firms of thousands of cases the
database is tens of GB at most: Medium (4 GB) or Large (8 GB, the first size with dedicated CPU) is a resize, not a redesign.
At 200 firms: Large or XL, and a read replica becomes a question; nothing in the design should depend on a size.

## 2. Backups

Source: https://supabase.com/docs/guides/platform/backups , https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery , https://supabase.com/docs/guides/platform/clone-project , https://supabase.com/docs/guides/deployment/going-into-prod

- Free: no managed backup a customer can use ("Database backups are not available for download for Free Plan projects";
  the pricing page lists backup retention as not included). The docs tell Free projects to export with `supabase db dump`
  and keep copies off site.
- Pro: daily backups, last 7 days. Team: 14 days. Enterprise: up to 30.
- PITR add-on (Pro and up): 7 days $0.137/h (~$100/month), 14 days ~$200, 28 days ~$400; WAL shipped every two minutes
  (worst-case RPO two minutes); enabling it replaces the daily backups. The page read says it is available on all
  compute sizes; older versions of the docs required at least Small: to confirm in the dashboard (unverified detail).
- Projects on Postgres 15.8.1.079 and newer use physical backups (ONE is on 17.11, measured). A physical backup is the
  whole database directory, so the `auth` schema (users, hashed passwords) is in it: the clone page lists
  "Auth user accounts, hashed passwords, and auth records" as copied by a restore to a new project.
- NOT in any database backup: Storage objects ("Database backups do not include objects you store via the Storage API";
  only their metadata rows), passwords of custom roles (daily backups), Edge Functions, auth settings, API keys.
- Restore to a new project: paid plans with physical backups; the new project stays in the SAME region.
  Warning from the docs: pg_cron / pg_net jobs start running in the restored copy at once.

Status: confirmed-in-docs (the audit's open question "the free plan has none: to confirm" is settled: none usable).
Design consequence: today ONE's only copy is its own nightly sweep into a bucket of the same project, which no
managed backup covers. Pro gives 7 daily physical backups of the database including auth. The files of the firms
(Storage) need their own copy outside the project in every design (section 10). PITR at ~$100/month is 2.5 times
the rest of the bill: name it as an owner decision for when a real firm's data is in, not a default. An off-vendor
`pg_dump` from the VPS stays worth having because managed backups restore only inside the vendor.

## 3. Regions and moving a project

Source: https://supabase.com/docs/guides/platform/regions , https://supabase.com/docs/guides/platform/migrating-within-supabase , https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore , https://supabase.com/docs/guides/troubleshooting/migrating-auth-users-between-projects , https://supabase.com/docs/guides/auth/signing-keys , https://supabase.com/docs/guides/api/api-keys

- South America (Sao Paulo), `sa-east-1`, is an available region.
- "Once you select a region for your project, you cannot change it." Restore-to-a-new-project keeps the source's region.
  So Sao Paulo is a NEW project plus a logical migration.
- Documented path (CLI): `supabase db dump --role-only`, then the schema, then `--data-only --use-copy`; restore with
  `psql --single-transaction` and `SET session_replication_role = replica` for the data (triggers off).
  The dump carries the `auth` and `storage` schemas' rows ("You can migrate all tables in the auth schema": users with
  hashed passwords; `auth.mfa_factors` is one of those tables, though the page does not name MFA factors: verify on a rehearsal).
- NOT carried, reconfigured by hand: Storage objects (only metadata; the docs give a supabase-js copy script, 10 files at a
  time), Storage settings, auth settings (SMTP, templates, redirect URLs, hooks, MFA settings), API keys, Realtime settings,
  database settings and extensions, add-ons, compute size, network restrictions, Edge Functions. A Vault/pgsodium root key
  must be copied before the old project is paused (ONE does not use supabase_vault: audit).
- Signed-in users: each project has its own signing key. "If the new project's key differs, existing tokens will become
  invalid" and people sign in again. Sessions survive only if the same key is used: a legacy JWT secret can be set on the new
  project, or a shared secret you hold can be imported; an asymmetric private key cannot be exported from Supabase and cannot
  be reused. ONE publishes an ES256 key (measured), so a move means every person signs in again, and the project URL, the anon
  key and the service-role key all change (Vercel env, the VPS's relogio.env, the browser bundle at build time).
- Legacy `anon` / `service_role` JWT keys are to be deprecated "in early 2027" in favour of publishable (`sb_publishable_`) and
  secret (`sb_secret_`) keys; both systems work side by side. The new keys go in the `apikey` header, not `Authorization: Bearer`.

Status: confirmed-in-docs for the audit's assumption (new project + data load); differs-from-audit in that no design
mentions the forced sign-in, the key change in three places, or the 2027 key deprecation.
Design consequence: do the move while there are 5 users and 147 MB (a dump and restore of minutes, 114 Storage files
besides the backups bucket). The cutover the migrations auditor describes (create the Sao Paulo project from the baseline,
data-only load) matches the documented path. Create the new project with the new key types and asymmetric signing from
the start, so the 2027 deprecation costs nothing later. Plan a short write freeze: the logical dump is not a live replication.

## 4. PostgREST as Supabase runs it

Source: https://supabase.com/docs/reference/api/v1-update-postgrest-service-config , https://docs.postgrest.org/en/stable/references/configuration.html , https://docs.postgrest.org/en/stable/references/connection_pool.html , https://docs.postgrest.org/en/stable/references/schema_cache.html , https://docs.postgrest.org/en/stable/references/transactions.html , https://supabase.com/docs/guides/api/using-custom-schemas , https://supabase.com/docs/guides/api/securing-your-api , https://supabase.com/docs/guides/database/postgres/timeouts , PostgREST source at tag v13.0.0, src/PostgREST/SchemaCache.hs

- Pool: configurable through the Management API (`PATCH /v1/projects/{ref}/postgrest`): `db_pool` (null = the platform
  picks by compute size; 10 measured on Nano), `db_pool_acquisition_timeout` (default 10 s, then HTTP 504 PGRST003),
  `db_pool_max_lifetime` (default 1800 s, range 0-3600), `db_pool_max_idletime` (default 30 s, range 0-60), plus `db_schema`,
  `db_extra_search_path`, `max_rows`. PostgREST's own docs: do not raise the pool before fixing query time and request count.
- This settles two open questions of the audit: by default a pooled connection is closed after 30 s idle and at most 30
  minutes old (the project's actual values are whatever the config endpoint returns: not read). So the 18 MB of per-backend
  catalog cache and plans (measured) is rebuilt whenever traffic pauses for 30 s; the pool grows and shrinks on demand.
  Supabase's guidance: with heavy Data API use keep the Supavisor pool under 40% of max connections.
- Exposed schemas: a list (`db_schema`, dashboard "Exposed schemas"). Another schema is exposed by adding it there and
  granting usage and privileges to anon / authenticated / service_role; supabase-js picks it with `db: { schema }` at client
  creation or `.schema('api')` per call (headers Accept-Profile / Content-Profile).
- Schema cache and functions: the docs do not say it; the source does. The functions query is filtered to the exposed
  schemas (`p.pronamespace = ANY($1::regnamespace[])`), while tables and views of every non-system schema are read (columns
  only for exposed schemas) and filtered afterwards. So functions moved to a schema that is not exposed stop weighing on the
  cache and on its reload. Read at tag v13.0.0; which PostgREST version the project runs was not checked (unverified).
- Reload: `NOTIFY pgrst, 'reload schema'`, SIGUSR1, or a `ddl_command_end` event trigger that notifies (Supabase installs
  one by default: not re-checked here). Notifications in a burst are debounced in a 100 ms window. The docs do not say that a
  reload blocks requests; if a reload fails (statement timeout, pool timeout) PostgREST "will continue serving requests in a
  best effort basis" with the old cache. Slow cache queries are attributed to "system catalog bloat". The 77.8 s measured is
  far outside what the docs describe as normal.
- Timeouts: anon 3 s, authenticated 8 s, service_role none of its own so it inherits authenticator's 8 s, postgres capped by
  the global default (2 minutes by default; 45 s measured here). Change with `alter role ... set statement_timeout` then
  `NOTIFY pgrst, 'reload config'`. A function can carry its own (`create function ... set statement_timeout to '4s'`):
  PostgREST hoists it to the transaction. Dashboard and API queries have a maximum of 60 s.
- Each request is one transaction: role set, `request.jwt.claims` and headers as transaction settings, the impersonated
  role's settings applied, then the pre-request function, then the main query as a prepared statement; READ COMMITTED;
  GET on a table is READ ONLY.
- Pre-request: `alter role authenticator set pgrst.db_pre_request = 'public.check_request'; notify pgrst, 'reload config';`
  It runs on every Data API request only (not Realtime, not Storage).
- Supabase's own RLS page: "Never create [a security definer function] in an exposed schema."

Status: confirmed-in-docs for what the designs assume (an `api` schema exposed, `worker` and `private` not; per-role
timeouts as measured). differs-from-audit: the audit left pool retention as unknown; the default is 30 s idle / 1800 s life.
Design consequence: the three-schema split is supported end to end and directly shrinks the cache that took 77.8 s to
load; 1,857 security-definer functions in `public` are against the platform's written advice. Give the clock's role
its own timeout rather than inheriting 8 s (a role-level setting), or better move the worker off PostgREST (section 5).
A screen's one read function can carry its own timeout. Raising `db_pool` is possible but is the docs' last resort.

## 5. The connection pooler and direct connections

Source: https://supabase.com/docs/guides/database/connecting-to-postgres , https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits , https://supabase.com/docs/guides/database/connection-management , https://supabase.com/docs/guides/troubleshooting/supavisor-faq-YyP5tI , https://supabase.com/docs/guides/platform/manage-your-usage/ipv4 , https://supabase.com/docs/guides/database/drizzle , https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package

| Way | Host:port | IP | Prepared statements | LISTEN, session SET, advisory locks, temp tables | For |
|---|---|---|---|---|---|
| Direct | db.<ref>.supabase.co:5432 | IPv6; IPv4 with the add-on | yes | yes | persistent servers, migrations, pg_dump |
| Shared pooler, session mode (Supavisor) | aws-N-<region>.pooler.supabase.com:5432 | IPv4, every plan | yes | yes | persistent clients on IPv4-only networks |
| Shared pooler, transaction mode | same host, port 6543 | IPv4 | no (`prepare: false` in postgres.js / Drizzle) | no: state is lost between transactions | serverless and edge functions |
| Dedicated pooler (PgBouncer) | db.<ref>.supabase.co:6543 | IPv6; IPv4 with the add-on | yes (PgBouncer >= 1.21) | no (transaction mode only) | high load, Pro and up; runs on the database's own machine |

- IPv4 add-on: $0.0055/hour, about $4 a month per database.
- Serverless guidance: transaction mode, and a client pool of 1 connection per function instance, raised only on evidence
  of queuing (postgres.js defaults to 10 per warm instance). Vercel: `attachDatabasePool(pool)` from `@vercel/functions`
  releases idle clients before a Fluid Compute function suspends; the page names pg, MySQL2, MariaDB, MongoDB, ioredis,
  Cassandra "and other compatible pool types" (postgres.js is not named: unverified).
- The pool size (default 15 up to Medium, 20 on Large) is per user + database + mode, set in the dashboard, and is shared
  as a setting by Supavisor and PgBouncer. Budget: direct + shared-pooler backends + dedicated-pooler backends + Supabase's
  own services (Auth, Storage, PostgREST, health checker) must stay under max connections (60 on Micro, 90 on Small).
- `SET LOCAL` / `set_config(..., true)` inside a transaction works in transaction mode (the docs: run session-level things
  "inside the transaction that needs them"). No Supabase page documents "the server sets role and request.jwt.claims per
  transaction over SQL" as a recipe; the RLS-performance page uses exactly those two statements to reproduce an API request
  by hand. The recipe is workable, not officially documented (unverified as a recommendation).

Status: confirmed-in-docs. Design consequence: the designs' "server reads over a pooled SQL connection" means the
transaction pooler at port 6543 with `prepare: false`, one connection per function instance, every request a single
transaction that begins with `set local role` and the claims: no session state can be relied on. Without prepared
statements each call is parsed and planned again, which matters less for one function call per screen than for ad hoc SQL
(a PL/pgSQL function's inner plans are still cached per backend, and the pooler's backends outlive PostgREST's 30 s idle).
The worker that wants LISTEN must use session mode (port 5432, IPv4, free) or the direct address (IPv6, or $4/month for
IPv4; whether the VPS has IPv6 was not checked). One session-mode connection held by the worker costs one of the 15 pool
slots of its role. On Pro, the dedicated pooler removes one network hop for the app; with Vercel in gru1 and the database
in sa-east-1 either pooler is in-region.

## 6. Realtime

Source: https://supabase.com/docs/guides/realtime/broadcast , https://supabase.com/docs/guides/realtime/authorization , https://supabase.com/docs/guides/realtime/postgres-changes , https://supabase.com/docs/guides/realtime/limits , https://supabase.com/docs/guides/realtime/settings , https://supabase.com/docs/guides/realtime/architecture

- Broadcast from the database: `realtime.send(payload, event, topic, private)`, `realtime.send_binary(...)`, and
  `realtime.broadcast_changes(topic, event, operation, table, schema, new, old)` for use in a trigger. They insert into
  `realtime.messages` (daily partitions, dropped after 3 days); Realtime reads that table's WAL and pushes to subscribers.
  A public send reaches only public channels and a private send only private ones. Caveat in the docs: the day's partition
  is created when a client connects; with no client connected yet the insert fails and is logged as a warning. Replay of
  database-sent messages: `since` + `limit` (max 25).
- Private channels: the client subscribes with `config: { private: true }` after `supabase.realtime.setAuth()`; access is
  an RLS policy on `realtime.messages` using `realtime.topic()` and the JWT claims (select = receive, insert = send).
  Policies are evaluated at join and when a new JWT is sent, then cached for the connection: no query per message, and a
  removed member keeps receiving until the token expires. "Allow public access" can be turned off so only private channels join.
- Postgres Changes: every change is authorized against every subscriber and processed on one thread; the docs say to use
  Broadcast "if you expect more than ~3,000 concurrent subscribers on the same changes".
- Limits: Free 200 concurrent connections, 100 messages/s, 100 joins/s; Pro 500 / 500 / 500 (10,000 / 2,500 / 2,500 with the
  spend cap off); 100 channels per connection; Broadcast payload 256 KB (Free) or 3,000 KB. Quota on Pro: 5 M messages a
  month then $2.50 per million; 500 peak connections then $10 per 1,000. A message delivered to N subscribers counts N.
- Realtime can be turned off per project ("Enable Realtime service"): it then "releases the database connections and
  Postgres Changes replication slot it holds for your project" and rejects connections with 403.

Status: confirmed-in-docs. The audit found no use of Realtime in the code.
Design consequence: (a) today, turning Realtime off frees its connections and replication slot on the 426 MB host at no
cost: a one-click change. (b) The designs that replace polling with "one Realtime channel per firm" fit the platform: a
version bump in a trigger calls `realtime.send` on a private topic such as `firm:<org_id>`, the policy checks membership
once per join, and the browser re-reads the card whose version changed. Size (estimated from the quota and the plan's
scale, people per firm assumed at 10): 50 firms = 500 sockets, exactly Pro's included peak; 200 firms needs the spend cap
off and about $10 to $20 a month more. Messages: send versions, not rows, and coalesce per transaction; 5 M a month is
about 115 delivered messages a minute around the clock (computed). (c) Keep a slow poll as the fallback: delivery is not
guaranteed (the docs offer replay, not a guarantee), and membership revocation lags by the token's life.

## 7. Auth

Source: https://supabase.com/docs/guides/auth/signing-keys , https://supabase.com/docs/reference/javascript/auth-getclaims , https://supabase.com/docs/guides/auth/server-side/nextjs , https://supabase.com/docs/guides/auth/auth-hooks , https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook , https://supabase.com/docs/guides/auth/auth-mfa , https://supabase.com/docs/guides/auth/sessions , https://supabase.com/docs/guides/auth/rate-limits

- Signing keys: ES256 (recommended), RS256, HS256 (not recommended), EdDSA "coming soon". A key is standby (published in the
  JWKS, not signing), in use, previously used (still trusted) or revoked. "Rotate keys" only changes which key signs new
  tokens; nobody is signed out. Wait at least the token lifetime plus 15 minutes before revoking the old key.
  JWKS at `/auth/v1/.well-known/jwks.json`, cached 10 minutes at the edge and 10 more in the client library.
  The public keys can also be embedded so verification needs no network call at all.
- `getClaims()`: with an asymmetric signing key it verifies the token locally against the cached JWKS; with a symmetric key
  it "always sends a request to the Auth server", like getUser. The measured fact is that the project publishes one ES256
  key; a standby key is published too, so whether tokens are SIGNED with it is still open (read `alg` of one access token).
  If the legacy HS256 secret is still "in use", one click on "Rotate keys" makes getClaims local.
- Server guidance for Next.js today: "Always use supabase.auth.getClaims() to protect pages and user data"; "Never trust
  supabase.auth.getSession() inside server code"; getUser is the network call for a fresh user record.
- What local verification misses: a sign-out, a ban or a deleted session until the access token expires (default 1 hour;
  the docs advise not below 5 minutes). The check is whether the token's `session_id` still exists in `auth.sessions`.
- Custom access token hook: available on Free and Pro. A Postgres function `(event jsonb) returns jsonb`, granted to
  `supabase_auth_admin` only, with 2 seconds to finish (HTTP hooks 5 s). It runs before a token is issued, refreshes
  included (`authentication_method` can be `token_refresh`). Required claims must stay (iss, aud, exp, iat, sub, role, aal,
  session_id, email, phone, is_anonymous). The docs warn about large tokens with SSR frameworks (cookies).
- MFA: the level is the `aal` claim (`aal1` / `aal2`), methods in `amr`. RLS can require it with a restrictive policy:
  `using ((select auth.jwt()->>'aal') = 'aal2')`. Password- and MFA-verification hooks are Team and Enterprise only.
- Session controls (time-box, inactivity timeout, single session per user): Pro and up.
- Rate limits per IP: token endpoint (refresh included) 150 per 5 minutes; the row "sign-ups and sign-ins" (30 per 5
  minutes) lists `/auth/v1/user` among its paths, without saying whether reads are counted (unverified; server-side calls
  from Vercel share few IPs). Built-in e-mail: 2 e-mails an hour for the whole project; with custom SMTP it is configurable
  (default 30 an hour). The audit's open question on SMTP matters: without Resend as SMTP, auth e-mails are capped at 2 an hour.

Status: confirmed-in-docs for the request-fanout and security designs (local verification, aal from the claims), with two
conditions the designs must state: the in-use key must be asymmetric, and a local check does not see a sign-out or a
removed membership. Design consequence: middleware and the server shell use getClaims (0 round trips after the first JWKS
fetch per instance); firm and role may ride in the token through the hook (so RLS helpers read `auth.jwt()` instead of
`memberships`), but then a change of firm or role takes effect at the next refresh, so the security design's
"membership version checked by the first query" is still needed for removal at once. Keep the hook trivial (2 s budget,
on a database that today takes seconds): a primary-key read of one row. Keep getUser for the few acts that must see a
fresh user (password change, MFA enrolment).

## 8. RLS performance

Source: https://supabase.com/docs/guides/database/postgres/row-level-security , https://supabase.com/docs/guides/database/postgres/row-level-security-performance

- Index every column a policy filters on (a column counts only when it leads a btree index).
- Wrap function calls: `(select auth.uid()) = user_id`, so the planner runs it once per statement as an initPlan; only
  when the result does not depend on the row.
- Name the role: `to authenticated`, so the policy is not evaluated for anon.
- Avoid a join back to the row's table in the policy: `team_id in (select team_id from team_user where user_id = (select auth.uid()))`.
- A security definer helper can read the membership table without its own RLS; set `search_path = ''`, qualify names,
  and never place it in an exposed schema.
- Repeat the policy's filter in the query itself (`.eq('org_id', ...)`) so the planner can use the index.
- Views bypass RLS unless created `with (security_invoker = true)` (Postgres 15+).
- Authorization data belongs in `app_metadata` (not user-editable), and a token's claims are stale until refresh.

Status: confirmed-in-docs. Design consequence: the security design's single generated policy
`org_id = (select current_firm())` is the documented fast shape; every firm table needs `org_id` leading an index (the
schema audit's composite `(org_id, ...)` keys give that); helpers live in a schema that is not exposed.

## 9. Queues and schedules inside the database

Source: https://supabase.com/docs/guides/queues , https://supabase.com/docs/guides/queues/quickstart , https://supabase.com/docs/guides/queues/pgmq , https://supabase.com/docs/guides/cron , https://github.com/citusdata/pg_cron , https://supabase.com/docs/guides/database/extensions/pg_net

- Supabase Queues = the `pgmq` extension (Postgres 15.6.1.143 or later; ONE is on 17.11). Per queue a table `pgmq.q_<name>`
  and an archive `pgmq.a_<name>`; `send` / `send_batch` with a delay in seconds, `read` with a visibility timeout,
  `read_with_poll`, `pop`, `archive`, `delete`, `set_vt`, `metrics`; `read_ct` counts deliveries. FIFO, "without priority
  levels". The docs describe no deduplication key, no dead-letter routing and no notification: consumers poll.
  Optional exposure through PostgREST as `pgmq_public`. No plan restriction or quota is stated.
- Supabase Cron = `pg_cron`: SQL, a database function or an HTTP call on a schedule from every 1-59 seconds to yearly;
  GMT; at most one running instance of a given job (a second trigger queues); the docs recommend no more than 8 jobs at once
  and no job over 10 minutes; `cron.job_run_details` is not cleaned automatically; whether runs missed during downtime are
  caught up is not stated (unverified; assume not). The troubleshooting page on memory names pg_cron among extensions that
  "can use a lot of memory".
- `pg_net`: asynchronous HTTP from SQL (`net.http_get`, `http_post` JSON only, `http_delete`; no PUT/PATCH); the request
  leaves after the transaction commits; responses kept 6 hours in unlogged tables (lost on a crash); default timeout 2 s;
  about 200 requests a second; no retry is documented.

Status: confirmed-in-docs that all three exist; differs-from-audit only if a design assumes pgmq replaces the jobs table.
Design consequence: pgmq does not give what ONE's rules require of a queue (idempotent enqueue by `(kind, key)`, lanes
with their own concurrency, `run_at` recomputed from the data, a dead row the operator sees, the firm on every row under
RLS): the hand-made `jobs` table of the background-work design is the right tool, and it is one table. pg_cron can replace
the external clock only as the tick: a job every minute that inserts the periodic rows that are due and notifies, with no
HTTP round trip and no dependence on the VPS being awake; the worker that runs Chromium, LibreOffice and the AI calls stays
outside the database either way. pg_net is not a delivery mechanism for anything that must arrive (no retry, unlogged).
Simplest reliable shape: the worker's own timer plus LISTEN for latency; pg_cron is optional insurance, not a requirement.

## 10. Storage

Source: https://supabase.com/docs/guides/storage/pricing , https://supabase.com/pricing , https://supabase.com/docs/guides/storage/s3/authentication , https://supabase.com/docs/guides/storage/s3/compatibility , https://supabase.com/docs/guides/self-hosting/copy-from-platform-s3

- Price: Free 1 GB; Pro and Team 100 GB included, then $0.0213 per GB-month. Egress 250 GB included on Pro, then $0.09/GB
  ($0.03 cached). ONE holds 138 MB (measured): Storage costs nothing extra until the firms' documents pass 100 GB.
- S3-compatible endpoint: `https://<ref>.storage.supabase.co/storage/v1/s3`, region as shown in the settings, path style,
  SigV4. S3 access keys made in the dashboard "provide full access to all S3 operations across all buckets and bypass RLS":
  server only. ListObjectsV2, Get, Put, Copy and multipart are supported; no versioning through S3.
- Copying a bucket out: `rclone copy` between the project's S3 endpoint and any other S3 store; rclone needs
  `--s3-list-version 2`. Between two Supabase projects the docs give a supabase-js script. Buckets must exist at the destination.
- Database backups never contain the objects (section 2).

Status: confirmed-in-docs. Design consequence: the off-vendor copy of the firms' files is one scheduled `rclone` run from
the VPS with a server-side S3 key; the nightly 311-upload backup sweep into the project's own bucket (7,045 objects) can
become one `pg_dump` object a night stored outside the project. The S3 key is one more secret that bypasses RLS: it
belongs only in the worker's secret store, never in Vercel.

## 11. What runs on the project's own compute

Source: https://supabase.com/docs/guides/troubleshooting/exhaust-ram , https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits , https://supabase.com/docs/guides/database/connection-management , https://supabase.com/docs/guides/realtime/architecture

- "Every Supabase project runs in its own dedicated virtual machine"; "Supabase requires a wide range of services other than
  Postgres to operate"; on the 1 GB size "it is not unusual for your project to have a base memory usage of ~50%"; "If your
  swap is above 70%, chances are high that your compute hardware is not suitable for your workload."
- The docs give no per-service memory breakdown. What they do say: the dedicated pooler (PgBouncer) "runs on the same
  machine as your database" and uses its resources; the shared pooler (Supavisor) is multi-tenant, so not on the project's
  machine; Realtime is "a globally distributed Elixir cluster" that connects to the database from the nearest region and
  holds connections and a replication slot (the page does not say whether any Realtime process is on the project's VM:
  unverified; host-facts.md counts realtime among the host's processes, which the docs neither confirm nor deny).
  Auth, Storage and PostgREST each hold database connections under their own roles (`supabase_auth_admin`,
  `supabase_storage_admin`, `authenticator`), and monitoring uses `supabase_admin`.

Status: confirmed-in-docs in general, unverified per service. Design consequence: memory arithmetic. On Micro (1 GB)
about 500 MB is taken before the first query (docs), leaving room for the 147 MB database in cache but little for ten warm
backends of 18 MB (measured) plus the worker's: Micro would leave swap behind only narrowly. Small (2 GB) is the first
size with real headroom and costs $5 more. The measured swap (46 to 79% of 1 GB) is at or over the docs' 70% line for
"hardware not suitable". Cutting per-backend memory (fewer wide functions per screen, a narrow `api` schema) is what keeps
Small enough as firms grow; the dedicated pooler would add its own memory to the same machine.

## 12. Other platform facts the audit's open questions touch

- Staging without a second project: Branching. A persistent branch is "recommended for environments like staging"; billed
  $0.01344 an hour per branch (the Micro rate, about $10 a month; compute credits do not apply to branches); schema is built
  from the migrations in the repository or the dashboard's history, no data by default. ONE keeps its own migration ledger
  under packages/db/migrations rather than `supabase/migrations`: whether branching can use it was not checked (unverified).
  A plain second project costs the same and has no such dependency.
- Which plan the project is on: Nano exists only on Free (or as a leftover billed as Micro), and 426 MB matches "up to
  0.5 GB". The project's actual plan can only be read in the dashboard (not verified here).
- Free plan pause: a Free project with low activity for 7 days is paused. Production has a clock calling it every five
  minutes, so it does not pause; a separate idle Free development project would.
- Postgres major upgrades take the project offline; `cron.job_run_details` should be pruned first.

## What was not settled by a page

1. Downtime of a compute-size change (not stated on the pages read).
2. Whether the project's access tokens are signed with the ES256 key (one token header read settles it).
3. Whether `/auth/v1/user` reads count toward the 30-per-5-minutes row.
4. PostgREST's version on the project, and so whether the v13 schema-cache source applies exactly.
5. Whether a schema-cache reload delays requests (docs silent; they only describe a failed reload as harmless).
6. Per-service memory on the project's VM, and where the Realtime process runs.
7. Whether `auth.mfa_factors` survives a CLI dump and restore intact (rehearse with one enrolled user).
8. PITR's minimum compute size (the page read says all sizes).
9. pg_cron catch-up after downtime.
10. `attachDatabasePool` with postgres.js.
11. The project's actual PostgREST pool settings (defaults quoted; the config endpoint was not called).

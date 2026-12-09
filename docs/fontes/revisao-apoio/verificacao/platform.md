# Verification: platform facts (key: platform)

Read on 2026-12-08, each page fetched raw (curl of the page or of its Markdown twin) and read directly, not through a summarising tool.
Nothing identifying the product, the repository or a person went into a URL or a query. The repository was only read (one `sed` of
`packages/db/migrations/0000_init.sql`, lines 30 to 52). Design under check: `design/final-design.md`.

Verdict words: confirmed = I read the sentence or row myself; corrected = the page says something different or more; unverifiable = no official page settles it.

## P1. Supabase plan, compute, credits, mixing plans: CONFIRMED (one side remark corrected)

- https://supabase.com/pricing : Pro "From $25 / month"; "Paid plans include $10/mo in compute credits, enough to cover one Micro instance."
- https://supabase.com/docs/guides/platform/compute-and-disk (compute table):
  - `| Micro | $0.01344 | ~$10 | Shared | 1 GB | 10 GB |`
  - `| Small | $0.0206 | ~$15 | Shared | 2 GB | 50 GB |`
  - `| Medium | $0.0822 | ~$60 | Shared | 4 GB | 100 GB |`
  - `| Large | $0.1517 | ~$110 | Dedicated · 2 vCPUs | 8 GB | 200 GB |` (the usage page prints ~$111 for Large)
  - connections table (max database connections / pooler max clients / default pool size): Micro 60 / 200 / 15; Small 90 / 400 / 15; Medium 120 / 600 / 15; Large 160 / 800 / 20.
  - "In paid organizations, Nano Compute is billed at the same price as Micro Compute. ... Compute sizes are not auto-upgraded because of the downtime incurred. ... You cannot launch Nano instances on paid plans, only Micro and above - but you might have Nano instances after upgrading from the Free Plan."
- https://supabase.com/docs/guides/platform/manage-your-usage/compute : "Paid plans include $10 in Compute Credits, which cover one project running on Nano or Micro Compute size or portions of other Compute sizes. ... They reset monthly and do not accumulate." Example: Pro $25 + three Small $45, credits -$10, total $60.
- https://supabase.com/docs/guides/platform/billing-on-supabase : "Different plans cannot be mixed within a single organization. For example, you cannot have both a Pro Plan project and a Free Plan project in the same organization."
- The design's arithmetic holds: 25 + 15 (Small) + 10 + 10 (two Micro) - 10 = US$50; with Vercel US$20 = US$70. Old project closed 14 days on Small: 0.0206 x 24 x 14 = US$6.92 (design: US$5 to 8). 50 firms: Medium 25+60+20-10 = 95, + disk (25-8) x 0.125 = 2.1, + files (700-100) x 0.0213 = 12.8, about 110; Large 145 + 6.5 + 12.8 = about 164 (design: 110 to 165).
- CORRECTION of a side remark (item 0.1, "the restart's length is not documented"): the same page says "Compute instance changes are usually applied with less than 2 minutes of downtime, but can take longer depending on the underlying Cloud Provider."
- Storage overage is printed two ways: pricing page "$0.0213 per GB", billing page "$0.021 per GB". The design uses 0.0213.

## P2. PITR and daily backups: CONFIRMED

- https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery : `| 7 | $0.137 | ~$100 |`, `| 14 | $0.274 | ~$200 |`, `| 28 | $0.55 | ~$400 |`.
- https://supabase.com/docs/guides/platform/backups : "PITR is available on all compute sizes." (no minimum size). "Pro, Team and Enterprise Plan projects can enable PITR as an add-on." "in the worst case scenario, PITR achieves a Recovery Point Objective (RPO) of two minutes." "If you enable PITR, we will no longer take Daily Backups."
- Same page: "Pro Plan projects can access the last 7 days of daily backups." "Database backups do not include objects you store via the Storage API, as the database only includes metadata about these objects." "daily backups do not store passwords for custom roles".
- https://supabase.com/docs/guides/platform/clone-project (restore of a physical backup): transferred: "Auth user data (user accounts, hashed passwords, and authentication records from the auth schema)"; not carried: "Storage objects and settings. Only storage metadata is copied.", "Auth settings and API keys".
- Pricing page, Free column: "Automatic backups | Not included".

## P3. Region change and the move: CONFIRMED

- https://supabase.com/docs/guides/platform/regions : "South America (São Paulo), `sa-east-1`"; "Once you select a region for your project, you cannot change it. If you need to move to a different region, migrate to a new project within Supabase."
- https://supabase.com/docs/guides/platform/clone-project : "The data will remain in the same region as the source project" (so restore-to-new-project cannot change region).
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore : `supabase db dump ... --role-only`, then the schema, then `--use-copy --data-only`; restore with `psql --single-transaction ... --command 'SET session_replication_role = replica'`. Not carried: "Storage objects and settings. Only storage metadata is copied.", "Auth settings and API keys", "Realtime settings", "Database settings and extensions", compute size, network restrictions. Custom roles with LOGIN: "you must manually set their passwords in the new project."
- https://supabase.com/docs/guides/troubleshooting/migrating-auth-users-between-projects (last updated 2026-11-23): "You can migrate all tables in the auth schema—including users and their hashed passwords". "If the Signing key is different in the new project, existing tokens will become invalid, and users will be required to log in again to get new tokens. This will be the standard migration path." "You can't export the current key. You can't reuse an asymmetric private key in the new project."
- Second factors: no page names `auth.mfa_factors` or TOTP secrets. "all tables in the auth schema" covers the table; whether an enrolled factor verifies on the new project is NOT stated. The design says it is proved in the rehearsal: correct to keep it so.

## P4. Realtime quota and Auth: CONFIRMED, with one addition that matters (SMTP)

- Realtime, https://supabase.com/docs/guides/platform/billing-on-supabase : `| Realtime Message Count | 2 million | 5 million included, then $2.5 per million |`, `| Realtime Peak Connections | 200 | 500 included, then $10 per 1000 |`. https://supabase.com/docs/guides/realtime/limits : concurrent connections Free 200, Pro 500, Pro with no spend cap 10,000. So 500 is the included amount and the ceiling only while the spend cap is on.
- https://supabase.com/docs/guides/realtime/settings : disabled: "Realtime also releases the database connections and Postgres Changes replication slot it holds for your project". https://supabase.com/docs/guides/realtime/authorization : "they'll keep receiving messages until their JWT expires or a new one is sent."
- E-mail, https://supabase.com/docs/guides/auth/rate-limits : "2 emails per hour with the built-in email provider. You can configure this limit when you use custom SMTP or the Send Email hook."
  ADDITION, https://supabase.com/docs/guides/auth/auth-smtp : "Unless you configure a custom SMTP server for your project, Supabase Auth will refuse to deliver messages to addresses that are not part of the project's team." and, once custom SMTP is saved, "a low rate-limit of 30 messages per hour is imposed" until raised. So without custom SMTP an invitation or a reset to a firm's person is not delivered at all, not merely slowed.
- Access token: https://supabase.com/docs/guides/auth/sessions : "Most applications should use the default expiration time of 1 hour." "We do not recommend going below 5 minutes for the JWT expiration time."
- Refresh-token reuse: same page: "A refresh token can be used more than once within a defined reuse interval. By default this is 10 seconds and we do not recommend changing this value." A second exception exists: "If the parent of the currently active refresh token for the user's session is being used, the active token will be returned."
- Session check: same page: "You can check that the `session_id` claim in the JWT corresponds to a row in the `auth.sessions` table. If such a row does not exist, it means that the user has signed out." CAVEAT on the same page: "sessions are not proactively terminated when their maximum lifetime (time-box) or inactivity timeout are reached. Their rows can remain in the `auth.sessions` table after that point, so the presence of a row does not by itself mean the session is still valid." The page does not say that banning a user removes the row.
- getClaims: https://supabase.com/docs/reference/javascript/auth-getclaims : "If the project is not using an asymmetric JWT signing key (like ECC or RSA) it always sends a request to the Auth server (similar to GoTrueClient.getUser)".
- Signing keys: https://supabase.com/docs/guides/auth/signing-keys : JWKS "cached by Supabase's edge servers for 10 minutes ... client libraries may cache the keys in memory for an additional 10 minutes"; "you can copy the public keys into your app ... Copy every asymmetric key that isn't revoked: the in-use key, the standby key if you have one, and any previously used key."
- Default for a project created today: the docs pages do not say. The vendor's blog does: https://supabase.com/blog/jwt-signing-keys : "Starting October 1, 2025, all new projects will use asymmetric JWTs by default." Reading the `alg` of one access token (the design's day-1 item) still settles it for each project.
- Legacy API keys: https://supabase.com/docs/guides/getting-started/api-keys : "Supabase is deprecating the `anon` and `service_role` keys in early 2027."

## P5. PostgREST and Postgres on the platform: CONFIRMED

- Pool: https://supabase.com/docs/reference/api/v1-update-postgrest-service-config : body fields `db_pool` ("If `null`, the value is automatically configured based on compute size."), `db_pool_acquisition_timeout` (null = 10), `db_pool_max_lifetime` (0 to 3600, null = 1800), `db_pool_max_idletime` (0 to 60, null = 30).
- Timeouts: https://supabase.com/docs/guides/database/postgres/timeouts : "`anon`: 3s", "`authenticated`: 8s", "`service_role`: none (defaults to the `authenticator` role's 8s timeout if unset)", "`postgres`: none (capped by default global timeout to be 2min)". "Dashboard and Client queries have a max-configurable timeout of 60 seconds."
- Pre-request: https://supabase.com/docs/guides/api/securing-your-api : `alter role authenticator set pgrst.db_pre_request = 'public.check_request';` then `notify pgrst, 'reload config';`; "A pre-request function can raise an exception to stop a request."; "The `pgrst.db_pre_request` configuration only works with the Data API (PostgREST). It does not work with Realtime, Storage, or other Supabase products." (So the night's freeze by a pre-request function stops the Data API only: Storage uploads and Auth sign-ins on the old project are not stopped by it.) The alternative in the design, "the API role set to no login", is on no page I read: unverified.
- LISTEN: https://supabase.com/docs/guides/database/connecting-to-postgres : "Session-level state is lost between transactions. This covers `set` and `reset`, session-level advisory locks, `listen` and `notify`, and temporary tables. Run them inside the transaction that needs them, or use session mode or a direct connection instead." The docs therefore name session mode for LISTEN; the design calls it "not verified" and keeps a staging check, which is stricter than the docs.
- Reading `auth` from a definer function: the sessions page tells the developer to check `auth.sessions` (quote in P4); https://supabase.com/docs/guides/auth/managing-user-data : "A function created in the Dashboard or by a migration is owned by `postgres`" and "you can query the `auth.users` and `auth.identities` tables via the `SQL Editor`"; the restriction list of https://supabase.com/changelog/34270-restricting-access-on-auth-storage-and-realtime-schemas-on-april-21-2025 forbids creating or dropping tables, functions and indexes in `auth`, `storage`, `realtime` and says nothing against reading. No page prints the grants of `postgres` on `auth.sessions`, so the staging check of item 9 in section 11 stays worth its hour.

## P6. Vercel: CONFIRMED

- https://vercel.com/legal/terms (last updated 2026-10-19), "4. Hobby Plan": "You shall only use the Services under a Hobby plan for your personal or non-commercial use." "We reserve the right to disable or remove any Project or website deployment on the Hobby plan with or without notice at our sole discretion."
- Same terms (the facts file had left this unverified): "if you are on a Hobby plan or trial Pro plan, you agree that we may use Your Content to train our artificial intelligence (“AI”) and machine learning models, and we may share Your Content with third parties for the purpose of developing and improving their products ... If you are on a paid Pro plan, Model Training is not enabled by default and you may opt in to Model Training."
- https://vercel.com/docs/plans/pro-plan (2026-09-15): "$20/month Pro platform fee · 1 deploying team seat included · $20/month in usage credit"; "Additional paid seats (Owner or Member roles) for $20/month each"; spend notifications default "$200 per billing cycle".
- https://vercel.com/docs/cron-jobs/usage-and-pricing : `| Hobby | 100 cron jobs | Once per day | Per-hour (±59 min) |`, `| Pro | 100 cron jobs | Once per minute | Per-minute |`. "Cron Jobs are a legacy feature and will be migrated to Schedules in the future."
- https://vercel.com/docs/functions/limitations : "Hobby: 300s default and maximum. Pro and Enterprise: 300s default, 800s maximum, and 1800s extended maximum Beta." (with fluid compute).
- https://vercel.com/docs/instant-rollback : "For teams on a Pro or Enterprise plan, all deployments previously aliased to a production domain are eligible to roll back. Hobby users can roll back to the immediately previous deployment." "Vercel won't update environment variables if you change them in the project settings and will roll back to a previous build". "After a rollback, Vercel turns off auto-assignment of production domains. This means new pushes to your production branch won't go live automatically." (undo with `vercel promote`).
- https://vercel.com/docs/logs/runtime : Hobby "1 hour of logs", Pro "1 day of logs".

## P7. Next.js support policy: CONFIRMED

- https://nextjs.org/support-policy : "Maintenance LTS for Next.js 15 has been extended beyond its original end date of Oct. 21, 2026. We'll continue publishing security releases for Next.js 15 through Jan. 31, 2027." Supported versions: "16.x (Active LTS) Oct. 21, 2025", "15.x (Maintenance LTS) Oct. 21, 2024".

## P8. GitHub Actions: CONFIRMED

- https://docs.github.com/en/billing/reference/actions-runner-pricing : `Linux 2-core (x64) | actions_linux | $0.006`; `Linux 2-core (arm64) | actions_linux_arm | $0.005`; `Linux 4-core | linux_4_core | $0.012`; "GitHub rounds the minutes and partial minutes each job uses up to the nearest whole minute."
- https://docs.github.com/en/billing/concepts/product-billing/github-actions : `GitHub Free | 500 MB | $12 USD | 10 GB`, `GitHub Pro | 1 GB | $18 USD | 10 GB`; "As a guide, $300 USD covers 50,000 minutes on a standard Linux runner at $0.006 USD per minute." So Free = 2,000 Linux minutes, Pro = 3,000.
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners , private repositories: `Linux | 2 | 8 GB | 14 GB | x64 | ubuntu-latest`.
- The design's arithmetic: 47 to 50 billed minutes a push x 0.006 = US$0.28 to 0.30; 2,000 / 48 = 41 pushes; (150 - 41) x 0.29 = US$32, (200 - 41) x 0.29 = US$46. Holds on GitHub Free. The same line is written three ways in the design: "US$30 to 45" (headline, the total), "US$32 to 46" (the table), "US$15 to 45" (section 7 and row 17 of section 8).

## P9. MUI: CONFIRMED

- https://mui.com/blog/2026-and-beyond/ : "Pigment CSS remains in alpha phase and is currently on hold." "Pigment CSS is not being developed at the moment. ... So for now, development is paused."
- https://mui.com/x/introduction/licensing/ : Community plan, "published under an MIT license and it's free forever": `@mui/x-data-grid`, `@mui/x-date-pickers`, `@mui/x-charts`, `@mui/x-tree-view`, `@mui/x-scheduler`. Commercial: the `-pro` and `-premium` packages.

## P10. Anthropic API prices: CONFIRMED

- https://platform.claude.com/docs/en/about-claude/pricing (rows: base input, 5m cache write, 1h cache write, cache hit, output):
  - `| Claude Opus 5.5 | $4 / MTok | $5 / MTok | $8 / MTok | $0.20 / MTok | $20 / MTok |`
  - `| Claude Sonnet 5.5 | $2 / MTok | $2.50 / MTok | $4 / MTok | $0.10 / MTok | $10 / MTok |`
  - `| Claude Haiku 5.5 (for prompts up to 100,000 tokens) | $0.10 / MTok | $0.125 / MTok | $0.20 / MTok | $0.01 / MTok | $0.50 / MTok |`
  - `| Claude Haiku 5.5 (for prompts over 100,000 tokens) | $0.50 / MTok | $0.625 / MTok | $1 / MTok | $0.05 / MTok | $2.50 / MTok |`
  - "Cache hits and refreshes on Claude Opus 5.5 and Claude Sonnet 5.5 are priced at 0.05x the base input price." "All other models use the standard 0.1x multiplier."
  - "The Batch API allows asynchronous processing of large volumes of requests with a 50 percent discount on both input and output tokens."
  - Long context: "Claude 4.6 and later models (except Claude Haiku 5.5) ... include the full 1M token context window at standard pricing." "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices. A request's prompt length counts all of its input tokens, including cache reads and cache writes."
  - "Claude 4.7 and later models ... use a newer tokenizer ... This tokenizer produces approximately 30% more tokens for the same text."
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching : "Cache write tokens with a 5-minute TTL are 1.25 times the base input tokens price. Cache write tokens with a 1-hour TTL are 2 times". Minimum: "512 tokens for ... Claude Opus 5.5, Claude Opus 5, Claude Sonnet 5.5, ... and Claude Haiku 5.5". "Shorter prompts cannot be cached ... processed without caching, and no error is returned."
- Ratios: Sonnet = Opus / 2 (2/4, 10/20); Haiku = Sonnet / 20 below 100,000 prompt tokens (0.10/2, 0.50/10); above it Haiku is Sonnet / 4.
- The design's unit: 25,000 x 4/1e6 = US$0.10 input, 16,000 x 20/1e6 = US$0.32 output, so at most US$0.42 a draft ("0.15 to 0.45"); 500 pieces with one revision = 1,000 runs = US$150 to 450. The token count (25,000 for a 60,000-character library plus the rest) is the design's own estimate; the tokenizer note above (about 30% more tokens) and Portuguese text push it up, not down.

## P11. Resend free plan: read; the design states no number

- https://resend.com/pricing : Free "$0 / mo · 3,000 emails / mo · 100 emails a day · 3 domains"; Pro "$20 / mo · 50,000 emails / mo · ... No daily email limit".
- The design sends its alerts through Resend ("at most one per condition per hour", about eight conditions named in section 5) and asks for Resend as Auth's SMTP, with no e-mail line in the 5-firm bill. On the free plan all of that plus the product's own e-mails share 100 a day: eight conditions firing every hour would be 192 a day by themselves. The 50-firm line "e-mail US$20" matches Resend Pro.

## P12. pg_dump and default privileges: CONFIRMED (the mechanism is in the source, not in the manual)

- https://www.postgresql.org/docs/17/app-pgdump.html : "-x --no-privileges --no-acl: Prevent dumping of access privileges (grant/revoke commands)." So privileges are dumped by default as GRANT and REVOKE commands. The manual does not say against what they are computed.
- PostgreSQL source, REL_17_STABLE, `src/bin/pg_dump/dumputils.c`, `buildACLCommands`: "baseacls is typically the result of acldefault() for the object's type and owner." "Compare the actual ACL with the base ACL, extracting the privileges that need to be granted (i.e., are in the actual ACL but not the base ACL) and the ones that need to be revoked (the reverse)." And `pg_dump_sort.c`: `PRIO_DEFAULT_ACL, /* done in ACL pass */`, after every object.
- https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html : "ALTER DEFAULT PRIVILEGES allows you to set the privileges that will be applied to objects created in the future. (It does not affect privileges assigned to already-existing objects.)" "at object creation time, new object permissions are only affected by the default privileges of the current role".
- Together: on restore each function is created by the restoring role and takes that database's default privileges; the dump then applies only the difference between the source ACL and the built-in default (owner plus PUBLIC), so it revokes PUBLIC where the source had revoked it and never revokes what the target's own defaults added for `anon` and `authenticated`. A restore into a project whose defaults still grant to those roles leaves functions more open than in the source. The design's step (run the revokes first, then compare grants with zero difference as the gate) is right.
- Whether the new project has those defaults is not fixed: https://supabase.com/docs/guides/api/securing-your-api : "Default privileges differ between projects, depending on when the project was created and its Data API settings." and "Supabase is changing the platform default to revoke these automatic grants".
- SIDE FINDING in the repository block the design cites (`packages/db/migrations/0000_init.sql`, lines 40 to 47): line 43 is `alter default privileges for role postgres in schema public revoke execute on functions from public;`. The PostgreSQL page says of exactly this form: "This command has no effect, unless it is undoing a matching GRANT ... per-schema default privileges can only add privileges to the global setting, not remove privileges granted by it." Supabase's page says the same: "Postgres grants `execute` to `PUBLIC` through a global default, and a revoke limited to one schema can't remove it", and gives the working form `alter default privileges for role postgres revoke execute on functions from public;` (no `in schema`). So the comment at line 39 ("New functions are not executable by PUBLIC either") is not what the statement does: a new function is closed to PUBLIC only where its own migration revokes it. Not checked here: whether every migration does, and whether a pgTAP scan proves it.

## Other things read on the way

- A restored or moved project refuses DDL in `auth`, `storage`, `realtime` (changelog of 2025-03-18: "you will no longer be able to ... Create tables and database functions ... Drop existing tables or database functions ... Create indexes on existing tables"), so those schemas travel data-only, as the documented CLI path does; a plain `pg_dump` of everything cannot be replayed whole into a new project.
- "daily backups do not store passwords for custom roles": the optional worker login role of decision 4 needs its password set again after any restore.
- GitHub: the arm64 2-core Linux runner is US$0.005 a minute against US$0.006 for x64, same 2 cores and 8 GB for a private repository.

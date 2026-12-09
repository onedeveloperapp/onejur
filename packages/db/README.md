# packages/db

Onejuri's database, as files (docs/PLANO.md 4.2 and 4.8). Nothing here is applied by hand: the migrator
(`scripts/db/migrator.mjs`) applies it to the embedded PostgreSQL 17 of the tests and, from a clean copy of main, to
the free project.

## The layout

- `migrations/NNNN_assunto.sql` — tables, columns, indexes and data, numbered by `npm run db:new -- <assunto>`, which
  also writes the number's line in `migrations/NUMEROS.md`. Applied once, in order, each in its own transaction, with
  a 3 s `lock_timeout` and up to five more tries; recorded in `ops.schema_migrations` with its checksum (over the
  text without a BOM and with LF) and the commit. Never edited once main has it: a change is a new migration.
- `functions/`, `triggers/`, `policies/`, `grants/` — one file per object, applied again whenever its text changes, in
  that order and after the numbered migrations, with `check_function_bodies` off (a body may name a table another
  file creates in the same run; the tests run the bodies). Recorded in `ops.repeatable_objects` with the hash and the
  last commit that touched the file. What such a file attaches to a table goes with the table, so when any numbered
  migration is applied every trigger, policy and grant file is applied again (a migration that recreates a table, to
  partition it, gets them back), and when any function changes, every grant. To retire one, drop the object in a
  numbered migration and list the path in `removidos.txt`.
- `policies/_gerado/<schema>.<table>.sql` — written by `npm run db:gen` from the catalog of a migrated database, never
  by hand: every table of the table schemas gets its row level security on, and a firm table (an `org_id` column, or
  the key `FIRM_KEYS` names) its two policies, `firm_isolation` (the firm of whoever reads, `(select private.firm())`,
  once per query) and `second_factor` (restrictive: who has a verified factor reads only at aal2). A table that needs
  more has a hand-written `policies/<schema>/<table>.sql` beside it. `npm run check:db:gen` fails when a generated
  file is missing or stale.
- `triggers/_gerado/<schema>.<table>.sql` — also written by `npm run db:gen`, from `ops.mark_sources`: the three
  statement triggers of each table that moves a mark (with their transition tables) and the three of each table of
  reference data (the platform's revision). Every table is declared in `ops.mark_sources` in the migration that creates
  it (marks, reference or exempt with the reason); a catalog invariant fails on a table in none.
- `seeds/` — idempotent upserts of the platform's data, applied last and again whenever their text changes.
  `seeds/_gerado/ops.job_kinds.sql` is written by `npm run db:gen` from each domain's `work/kinds.ts`, with each kind's
  trigger and, for a kind by event or by stored instant, its reconciler (`worker.reconcile_<what>()`, the set query that
  enqueues what is due and has no job): the generator refuses a kind without one. The platform's data (instructions, module versions, court references), from
  `C:\AppsProjects\_sementes-one-2026-12-08` and with the name Onejuri.
- `tests/_fixture.sql` (and any `tests/_*.sql`) — applied to the test template after the migrations: invented people
  (`tests.person`), firms and memberships (`tests.firm`, `tests.member`, `tests.two_firms()`), the sign-in the server
  does (`tests.sign_in(person, aal)`: a session row, the claims, the role `authenticated`; `tests.sign_out()`), and ids
  kept across role changes (`tests.keep`, `tests.id`).
- `tests/<schema>/*.sql` — pgTAP, run by `npm run test:db` inside a transaction the runner rolls back, on a copy of a
  template database kept by the hash of the schema. A file never opens or closes its own transaction; every file
  that touches firm data runs with two firms.

## The rules the tools hold

- A numbered migration never defines a function, procedure, trigger or policy (the migrator and `npm run check:db`
  refuse it).
- No file of this folder starts with a BOM.
- A pending migration numbered below the highest applied stops the migrator, unless `NUMEROS.md` shows the allocator
  gave it and it is not applied yet, or the file says `-- migracao:fora-de-ordem`.
- A database says which environment it is (`ops.environment`: testes, desenvolvimento, homologacao, producao), and the
  migrator refuses to run against another one than the caller names.
- Nothing is reachable by default: `0001` revokes PUBLIC from the schemas and the default execute on functions, so
  every grant is written in `grants/`.

## Commands

- `npm run db:new -- <assunto>` — the next number and its file.
- `npm run test:db` — the template (built once per schema hash) and every pgTAP file, two copies at once by default
  (`--workers`, `--only`, `--fresh`, `--sql file`, `--then "command"`, `--keep`).
- `npm run test:db:tools` — the migrator's own tests and `tests-node/*.test.mjs`, what one pgTAP transaction cannot
  show (the queue under concurrent reservations, on a copy of the template, each connection in the worker's role).
- `npm run db:gen` / `npm run check:db:gen` — the generated policies, written or checked.
- `npm run check:db` — the checks the commit hooks run.

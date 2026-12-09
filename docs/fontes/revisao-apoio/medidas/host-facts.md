# The database host and the request path: what was measured on 2026-12-07 and 2026-12-08

These are measurements, taken by reading the host's own metrics and by timing the home's reads in rolled-back
transactions. They are established: do not re-derive them, and do not connect to the database.

## Where things run

- The web app: Next.js 15 on Vercel, plan Hobby, functions in São Paulo (`gru1`). Production address `one-platform-two.vercel.app`.
- The database: ONE Supabase project (ref `onlcepszjzcakcacmckx`), in **us-east-1** (N. Virginia). Production and development are the SAME project (the production bundle points at it). There is no staging project. A São Paulo project is on the owner's list and does not exist yet.
- Every database call of the app goes through supabase-js to PostgREST over HTTPS (one HTTP request per `.rpc()` or `.from()`), from São Paulo to Virginia: about 120 to 220 ms per round trip measured from Brazil.
- The clock that runs the sweeps every five minutes, ONE's own browser for court filing, the Word letterhead converter, Gotenberg and the art renderer run on a shared VPS (`apps/web/clock/compose.yml`). The clock calls the same PostgREST with the service role.
- The team's attendance panel is a Chatwoot server on that VPS (`packages/atendimento`), to be retired when ONE's own attendance screen replaces it.

## The host

- Compute size **Nano** (Supabase's free size): 426 MB of RAM in all for Postgres 17, PostgREST, the auth server, storage, realtime and the exporters. `shared_buffers` 224 to 287 MB, `max_connections` 60, `work_mem` 2184 kB. PostgREST's pool: 10 connections.
- It lives in swap: 460 to 790 MB of a 1 GB swap in use, about 2,400 pages per second swapped in and 25 MB/s read from disk while nearly idle, CPU about 100% in iowait. Since boot (47 days): 10 TB read from disk for a database of 147 MB, 32 hours of full IO stall and 10.5 hours of full memory stall.
- On 2026-12-08 from 03:18Z it stalled for more than nine hours after the daily `backup` sweep (254 s): clock beats of 200 to 500 s with 26 to 80 of the sweeps skipped per beat, production pages answering 504 (`MIDDLEWARE_INVOCATION_TIMEOUT`) or taking 15 to 60 s, the auth health check 33 s. It came back only after the project was restarted at 12:25Z, and fifteen minutes later swap already held 511 MB.
- The role `authenticated` has `statement_timeout = 8s`; `anon` 3 s. PostgREST refused 103 requests that waited more than its limit for a free pool connection (`pgrst_db_pool_timeouts_total`) before the restart, 15 in the first hour after it. PostgREST's last schema-cache load took 77.8 s.

## What one page costs

- The home (`/inicio`) fires about 25 database calls at once for one page view (`apps/web/src/app/(dashboard)/inicio/page.tsx`), besides what the dashboard layout reads.
- Each of those reads takes 0.1 to 1 s of database time when run alone (`firm_case_stock` about 1 s for a firm with 24 cases; most others 80 to 300 ms). Fired together over ten connections they took 6 to 36 s; `firm_today` took 21 s in one round. Nothing waited on a lock: all CPU and disk.
- One database connection holds 1.5 MB of private memory when fresh and 18 MB after running the home's reads once (catalog cache 8.3 MB, 148 cached plans, 17 compiled PL/pgSQL functions).
- When `firm_today` is among the reads cancelled at 8 s, the whole home shows only an error; the other reads that fail hide their cards with no message.
- The pulses the screens poll to stay current: `firm_pulse` 160 to 300 ms of database time per call and `case_pulse` 372 ms on average, though the code's comment supposes about ten milliseconds (`apps/web/src/lib/cases/pulse.ts`). An open case screen asks `case_pulse` every 1.5 to 2 s while ONE works on it; an open home asks `firm_pulse` every 20 s.

## How much real data there is

- 5 firms, 5 users, 30 cases. 106,836 rows in the whole database, 86,607 of them in `market_decisions` (court decisions collected for the forecast). 132 of the 313 tables hold no row.
- Storage: bucket `backups` 7,045 objects (104.6 MB), `firm-files` 57 objects (16.7 MB), `firm-files-copy` 57 objects (16.7 MB).

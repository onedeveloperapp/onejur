-- 0001 · fundação: os esquemas e os papéis · principal · 2026-12-08
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The schemas of F0 (docs/PLANO.md 4.2). The others are born with their phases: billing and vault in F1, ai in F2,
-- cases in F3, and so on; the module's schema (pax) only by its own migrations.
create schema if not exists core;
create schema if not exists ops;
create schema if not exists ref;
create schema if not exists docs;
create schema if not exists msg;
-- The function schemas: api (what the server calls for a person, never given a firm), admin (only the operator),
-- worker (only the worker), private (helpers and trigger functions, never exposed) and live (the one schema the
-- Data API exposes, a few thin functions the browser reads its marks through).
create schema if not exists api;
create schema if not exists admin;
create schema if not exists worker;
create schema if not exists private;
create schema if not exists live;

-- The roles without login the server and the worker take for a transaction (docs/PLANO.md 4.3). Roles belong to
-- the cluster, so they are created once and kept. The login roles, with their passwords, are made per project by
-- the user's setup step, never by a migration: the app's (NOINHERIT, no BYPASSRLS, owner of nothing, a member of
-- authenticated, operator and onejuri_server) and the worker's (a member of onejuri_worker).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'operator') then
    create role operator nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'onejuri_server') then
    create role onejuri_server nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'onejuri_worker') then
    create role onejuri_worker nologin noinherit;
  end if;
end
$$;

-- Nothing is reachable by default: the grants are written, one file per object, in packages/db/grants/.
revoke all on schema core, ops, ref, docs, msg, api, admin, worker, private, live from public;
alter default privileges revoke execute on functions from public;

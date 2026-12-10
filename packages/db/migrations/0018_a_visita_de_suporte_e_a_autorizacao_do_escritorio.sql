-- 0018 · a visita de suporte e a autorizacao do escritorio · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The support visit and the firm's authorization (docs/PLANO.md 4.2, "A visita de suporte"; parity OP-017, OP-018;
-- D43). A firm lets OneJur's support in for 1 to 168 hours (core.support_authorizations: one open at a time, a new one
-- closes the one before); the operator, at aal2, opens a visit to one person of a firm that allowed it, with a reason
-- the person reads (ops.support_visits, bound to the operator's verified session). While the visit is live, each
-- request of that operator session reads as the person in a transaction that Postgres keeps read only: my_viewer finds
-- the visit, turns the transaction read only and takes the person's claims, so no write of any kind gets through,
-- with no trigger and no check in each function. The visit ends by the operator or at its minutes; a visit going on
-- when the authorization ends keeps its own minutes and still writes nothing.
create table core.support_authorizations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  granted_by uuid references core.profiles (id) on delete set null,
  note text not null default '',
  granted_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  ended_by uuid references core.profiles (id) on delete set null,
  constraint support_authorizations_note check (char_length(note) <= 300),
  constraint support_authorizations_ends check (ends_at > granted_at),
  constraint support_authorizations_ended check (ended_at is null or ended_at >= granted_at)
);
create unique index support_authorizations_open on core.support_authorizations (org_id) where ended_at is null;
create index support_authorizations_firm on core.support_authorizations (org_id, granted_at desc);

create table ops.support_visits (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid references core.profiles (id) on delete set null,
  operator_session uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  authorization_id uuid references core.support_authorizations (id) on delete set null,
  reason text not null,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  constraint support_visits_reason check (char_length(reason) between 8 and 500),
  constraint support_visits_ends check (ends_at > started_at),
  constraint support_visits_ended check (ended_at is null or ended_at >= started_at)
);
create unique index support_visits_open on ops.support_visits (operator_id) where ended_at is null;
create index support_visits_firm on ops.support_visits (org_id, started_at desc);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.support_authorizations', 'marks', 'suporte', 'org_id', null),
  ('ops.support_visits', 'marks', 'suporte', 'org_id', null);

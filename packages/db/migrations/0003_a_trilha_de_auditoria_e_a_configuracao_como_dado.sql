-- 0003 · a trilha de auditoria e a configuração como dado · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The closed list of actions (docs/PLANO.md 4.2; parity OP-020, OP-A15): an event is recorded only for an action
-- listed here, and only by the kinds of actor the action names. Each domain adds its actions in its own migrations.
create table ref.audit_actions (
  action text primary key,
  actor_types text[] not null,
  description text not null,
  constraint audit_actions_name check (action ~ '^[a-z_]+([.][a-z_]+)+$'),
  constraint audit_actions_actor_types check (
    cardinality(actor_types) > 0 and actor_types <@ array['person', 'support', 'system', 'ai', 'client']
  )
);

-- The trail: it only grows, every event is written by private.record_audit in the transaction of its act, and the
-- kind of actor is derived from the session, never chosen. Ids and counts in the metadata, no personal data a reference
-- would do for. A firm's events go with the firm; a person's erasure keeps the event and loses the person.
create table ops.audit_events (
  id bigint generated always as identity primary key,
  org_id uuid references core.firms (id) on delete cascade,
  actor_id uuid references core.profiles (id) on delete set null,
  actor_type text not null,
  action text not null references ref.audit_actions (action),
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_events_actor_type check (actor_type in ('person', 'support', 'system', 'ai', 'client'))
);
create index audit_events_org on ops.audit_events (org_id, created_at desc);
create index audit_events_entity on ops.audit_events (entity_type, entity_id);

-- Configuration is data (rule 4): one row per key, its shape declared in TypeScript and checked when it is written,
-- read once per statement through private.knobs(). Never a secret; what is public is public on purpose.
create table ref.settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint settings_key check (key ~ '^[a-z][a-z0-9_]*$')
);

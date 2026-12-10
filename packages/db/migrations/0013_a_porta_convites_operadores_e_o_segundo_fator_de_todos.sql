-- 0013 · a porta: convites, operadores e o segundo fator de todos · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The door of F1 (docs/PLANO.md 6, F1; parity ID-002, ID-015, ID-017, OP-001): a firm enters OneJur only by the
-- operator's invitation until there is a price (D5), and a person joins a firm only by an invitation of who manages it.
-- Both are rows of one table: 'found' (the operator's, no firm yet, accepted by founding the firm) and 'join' (a
-- firm's, accepted by joining it). The link of each is a row of core.access_links by subject (one shown to copy, one
-- in each e-mail), kept only as a hash; revoking the invitation revokes them all.
create type core.invitation_kind as enum ('found', 'join');

create table core.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.firms (id) on delete cascade,
  kind core.invitation_kind not null,
  email text not null,
  -- 'found': the name the operator wrote, which the founder may change; 'join': null (the firm has its name).
  firm_name text,
  role core.firm_role not null default 'member',
  -- 'join': chosen by who invites; 'found': chosen by the founder when founding.
  firm_function core.firm_function,
  invited_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references core.profiles (id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references core.profiles (id) on delete set null,
  constraint invitations_kind_org check ((kind = 'found') = (org_id is null)),
  constraint invitations_join_function check (kind = 'found' or firm_function is not null),
  constraint invitations_found_name check (kind = 'join' or char_length(btrim(firm_name)) between 2 and 120),
  constraint invitations_role check (role <> 'owner'),
  constraint invitations_email check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  constraint invitations_closed_once check (accepted_at is null or revoked_at is null)
);
-- One open invitation per firm (or per founding) and address: inviting again replaces the open one.
create unique index invitations_open on core.invitations (kind, coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid), email)
  where accepted_at is null and revoked_at is null;
create index invitations_email on core.invitations (email) where accepted_at is null and revoked_at is null;
create index invitations_org on core.invitations (org_id, created_at desc);

-- Who operates the platform (docs/PLANO.md 4.2, "O operador"; D4): replaces profiles.is_superadmin. Read only by the
-- definer functions of admin and private; the operator role is taken by the server only at aal2, with the account
-- here and no visit going on. An operator belongs to no firm, on purpose.
create table ops.operators (
  user_id uuid primary key references core.profiles (id) on delete cascade,
  added_by uuid references core.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  removed_at timestamptz
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.invitations', 'marks', 'equipe', 'org_id', null),
  ('ops.operators', 'exempt', null, null, 'Read only by the operator''s own functions; no screen of a firm follows it.');

-- The operator acts under their own kind in the trail (private.record_audit), never as a person of a firm.
alter table ref.audit_actions drop constraint audit_actions_actor_types;
alter table ref.audit_actions add constraint audit_actions_actor_types check (
  cardinality(actor_types) > 0 and actor_types <@ array['person', 'support', 'operator', 'system', 'ai', 'client']
);
alter table ops.audit_events drop constraint audit_events_actor_type;
alter table ops.audit_events add constraint audit_events_actor_type
  check (actor_type in ('person', 'support', 'operator', 'system', 'ai', 'client'));

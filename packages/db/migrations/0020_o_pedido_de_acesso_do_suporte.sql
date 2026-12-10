-- 0020 · o pedido de acesso do suporte · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The operator asks a firm to let the support in (parity OP-019; D41): with a reason of 8 to 300 characters, never
-- while the firm already lets it in. Who manages the firm account, or decides for it, finds it waiting for them and
-- reads it by e-mail; the request closes when the firm lets the support in, when the firm says not now, or when the
-- operator asks again (one open per firm). Everyone of the firm reads the open request and its reason, never the
-- operator's name; the operator's dossier reads the last one and how it closed.
create table ops.support_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  operator_id uuid references core.profiles (id) on delete set null,
  reason text not null,
  requested_at timestamptz not null default now(),
  closed_at timestamptz,
  outcome text,
  closed_by uuid references core.profiles (id) on delete set null,
  constraint support_requests_reason check (char_length(reason) between 8 and 300),
  constraint support_requests_outcome check ((closed_at is null) = (outcome is null)
    and (outcome is null or outcome in ('granted', 'declined', 'replaced'))),
  constraint support_requests_closed check (closed_at is null or closed_at >= requested_at)
);
create unique index support_requests_open on ops.support_requests (org_id) where closed_at is null;
create index support_requests_firm on ops.support_requests (org_id, requested_at desc);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ops.support_requests', 'marks', 'suporte', 'org_id', null);

-- A kind of attention names the page that answers it (a path of the app), so a line opens where the person acts and
-- not only a case; and a kind may wait for who decides for the firm: the owner, an admin or a sócio.
alter table ref.attention_kinds add column place text;
alter table ref.attention_kinds add constraint attention_kinds_place check (place is null or place ~ '^/[a-z0-9/_-]*$');
alter table ref.attention_kinds drop constraint attention_kinds_needs;
alter table ref.attention_kinds add constraint attention_kinds_needs
  check (needs <@ array['manages', 'decides', 'books', 'bar']::text[]);

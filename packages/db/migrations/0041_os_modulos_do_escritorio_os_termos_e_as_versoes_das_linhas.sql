-- 0041 · os modulos do escritorio os termos e as versoes das linhas · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- What each module covers, in a line the firm reads in /settings/modulos (parity ID-044, PX-007).
alter table ref.modules add column covers text;
alter table ref.modules add constraint modules_covers check (covers is null or char_length(btrim(covers)) between 10 and 200);

-- The legal texts (parity ID-067, OP-024; D9): which exist, and which of them a person accepts to use OneJur. The
-- terms of a way of filing join with F6, and the texts a client accepts by their link with the client's page.
create table ref.consent_kinds (
  key text primary key,
  name text not null,
  asked boolean not null,
  position integer not null default 0,
  constraint consent_kinds_key check (key ~ '^[a-z][a-z-]{1,30}$'),
  constraint consent_kinds_name check (char_length(btrim(name)) between 3 and 60)
);

-- A text in a version, frozen once published: a correction is a new version, which takes the place of the one before
-- (retired_at). No legal text is seeded: until the company publishes one, its page says so and nothing is asked.
create table core.consent_terms (
  id uuid primary key default gen_random_uuid(),
  key text not null references ref.consent_kinds (key),
  locale text not null default 'pt-BR',
  version integer not null,
  title text not null,
  body text not null,
  published_by uuid references core.profiles (id) on delete set null,
  published_at timestamptz not null default now(),
  retired_at timestamptz,
  constraint consent_terms_locale check (locale = 'pt-BR'),
  constraint consent_terms_version check (version >= 1),
  constraint consent_terms_title check (char_length(btrim(title)) between 3 and 120),
  constraint consent_terms_body check (char_length(btrim(body)) between 50 and 100000),
  constraint consent_terms_once unique (key, locale, version)
);
create unique index consent_terms_one_in_force on core.consent_terms (key, locale) where retired_at is null;
create index consent_terms_published_by on core.consent_terms (published_by);

-- Who accepted which version, and where: by the person alone, once per version, never in a support visit. It is
-- never deleted but with the person's account, and the only change it may take is being revoked, once.
create table core.consent_acceptances (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references core.consent_terms (id),
  user_id uuid not null references core.profiles (id) on delete cascade,
  org_id uuid references core.firms (id) on delete set null,
  context text not null,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint consent_acceptances_context check (context in ('cadastro', 'entrada'))
);
create unique index consent_acceptances_one_current on core.consent_acceptances (term_id, user_id)
  where revoked_at is null;
create index consent_acceptances_user on core.consent_acceptances (user_id, accepted_at desc);
create index consent_acceptances_org on core.consent_acceptances (org_id);

-- The picture of a row before each change (parity ID-066, OP-023): the acceptances and the money, for the audit. No
-- session writes it; it leaves with the firm or with the person's account.
create table ops.record_versions (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid not null,
  org_id uuid references core.firms (id) on delete cascade,
  user_id uuid references core.profiles (id) on delete cascade,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  before jsonb not null
);
create index record_versions_row on ops.record_versions (table_name, row_id, changed_at desc);
create index record_versions_org on ops.record_versions (org_id);
create index record_versions_user on ops.record_versions (user_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.consent_kinds', 'reference', null, null, null),
  ('core.consent_terms', 'reference', null, null, null),
  ('core.consent_acceptances', 'exempt', null, null, 'The person''s own acceptance, which the page that made it already shows.'),
  ('ops.record_versions', 'exempt', null, null, 'A trail for the audit; no screen shows it.');

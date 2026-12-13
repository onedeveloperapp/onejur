-- 0082 · as fontes conferidas · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The verified sources (parity IA-051, IA-054; docs/PLANO.md F5): what a piece may cite, each as a lawyer cites it,
-- with the key and the words the citation reader of @onejur/knowledge gives it (the command that saves one calls the
-- reader; the database keeps no copy of the rule), its title, the passage that may be transcribed, the official https
-- address where it was checked, a note, the text before a change and since when it is in force. The platform's own are
-- the operator's (ref.legal_sources), the firm's are written by a sócio or an advogado, with who and when
-- (docs.legal_sources); a retirement says why and blocks the citation again.
create table ref.legal_sources (
  key text primary key,
  kind text not null,
  issuer text not null default '',
  number text not null,
  article text,
  citation text not null,
  title text not null,
  quote text,
  quote_before text,
  source_url text not null,
  note text,
  in_force_from date,
  module_key text references ref.modules (key),
  verified_at timestamptz not null default now(),
  retired_at timestamptz,
  retired_reason text,
  updated_at timestamptz not null default now(),
  constraint ref_sources_kind check (kind in ('lei', 'lei_complementar', 'constituicao', 'decreto', 'resolucao', 'sumula',
    'sumula_vinculante', 'tema', 'precedente', 'processo', 'enunciado', 'norma')),
  constraint ref_sources_texts check (char_length(citation) between 3 and 200 and char_length(title) between 3 and 300
    and coalesce(char_length(quote), 0) <= 4000 and coalesce(char_length(quote_before), 0) <= 4000
    and coalesce(char_length(note), 0) <= 1000),
  constraint ref_sources_url check (source_url ~ '^https://[^\s]{4,}$' and char_length(source_url) <= 500),
  constraint ref_sources_retired check ((retired_at is null) = (retired_reason is null))
);
create index ref_sources_module on ref.legal_sources (module_key);

create table docs.legal_sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  key text not null,
  kind text not null,
  issuer text not null default '',
  number text not null,
  article text,
  citation text not null,
  title text not null,
  quote text,
  quote_before text,
  source_url text not null,
  note text,
  in_force_from date,
  verified_by uuid references core.profiles (id) on delete set null,
  verified_at timestamptz not null default now(),
  retired_at timestamptz,
  retired_by uuid references core.profiles (id) on delete set null,
  retired_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint sources_kind check (kind in ('lei', 'lei_complementar', 'constituicao', 'decreto', 'resolucao', 'sumula',
    'sumula_vinculante', 'tema', 'precedente', 'processo', 'enunciado', 'norma')),
  constraint sources_key check (char_length(key) between 3 and 200),
  constraint sources_texts check (char_length(citation) between 3 and 200 and char_length(title) between 3 and 300
    and coalesce(char_length(quote), 0) <= 4000 and coalesce(char_length(quote_before), 0) <= 4000
    and coalesce(char_length(note), 0) <= 1000),
  constraint sources_url check (source_url ~ '^https://[^\s]{4,}$' and char_length(source_url) <= 500),
  constraint sources_retired check ((retired_at is null) = (retired_reason is null))
);
create unique index sources_key_live on docs.legal_sources (org_id, key) where retired_at is null;
create index sources_org on docs.legal_sources (org_id, retired_at);
create index sources_verified_by on docs.legal_sources (verified_by);
create index sources_retired_by on docs.legal_sources (retired_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('ref.legal_sources', 'reference', null, null, null, false),
  ('docs.legal_sources', 'marks', 'biblioteca', 'org_id', null, true);

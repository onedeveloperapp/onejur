-- 0053 · os papeis do caso · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- What OneJur issues (docs/PLANO.md F3; parity CA-058): each version of a document a firm gives out (a power of
-- attorney, later the contract, the declarations and the dossier), with the public code printed at the foot of each
-- page and the hash of its bytes, so anybody who receives it can check it at /verificar. Never deleted: withdrawn
-- (revoked) with who and why, and a new version names the one it replaces.
create table docs.issued_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null,
  title text not null,
  version integer not null default 1,
  code text not null,
  previous_id uuid references docs.issued_documents (id) on delete set null,
  file_id uuid not null,
  sha256 text not null,
  state text not null default 'issued',
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references core.profiles (id) on delete set null,
  revoke_reason text,
  unique (id, org_id),
  constraint issued_documents_code unique (code),
  constraint issued_documents_file unique (file_id),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete cascade,
  constraint issued_documents_code_form check (code ~ '^[A-HJKMNP-Z2-9]{12}$'),
  constraint issued_documents_kind check (kind ~ '^[a-z_]{2,40}$'),
  constraint issued_documents_title check (char_length(btrim(title)) between 2 and 160),
  constraint issued_documents_version check (version > 0),
  constraint issued_documents_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint issued_documents_state check (state in ('issued', 'revoked')),
  constraint issued_documents_revoked check (
    (state = 'revoked') = (revoked_at is not null)
    and (revoke_reason is null or char_length(btrim(revoke_reason)) between 3 and 400))
);
create index issued_documents_org on docs.issued_documents (org_id, issued_at desc);
create index issued_documents_previous on docs.issued_documents (previous_id);
create index issued_documents_revoked_by on docs.issued_documents (revoked_by);

-- The papers a client of a case signs (parity CA-047, CA-048): one per claimant and kind, written once the case has
-- the client's essential documents (worker.case_advance), from the platform's general power of attorney until the
-- firm's models join (F5). Issued on the firm's letterhead by the worker (docs.papers_issue): issuing, issued (its
-- document), incomplete (what the record lacks, said to the firm), failed (with the code), or cancelled by a person,
-- which stays cancelled (the advance never writes the same paper again).
create table docs.case_papers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  party_id uuid not null references cases.parties (id) on delete cascade,
  kind text not null,
  model text not null,
  state text not null default 'issuing',
  missing text[],
  problem text,
  document_id uuid,
  state_since timestamptz not null default now(),
  cancelled_by uuid references core.profiles (id) on delete set null,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (document_id, org_id) references docs.issued_documents (id, org_id),
  constraint case_papers_kind check (kind in ('power_of_attorney')),
  constraint case_papers_model check (model ~ '^[a-z0-9-]{3,60}$'),
  constraint case_papers_state check (state in ('issuing', 'incomplete', 'issued', 'failed', 'cancelled')),
  constraint case_papers_missing check (
    (state = 'incomplete') = (missing is not null and cardinality(missing) > 0)
    and (missing is null or missing <@ array['grantor_cpf', 'grantor_address', 'attorneys'])),
  constraint case_papers_problem check ((state = 'failed') = (problem is not null) and (problem is null or problem ~ '^[a-z_]{2,40}$')),
  constraint case_papers_issued check (state <> 'issued' or document_id is not null),
  constraint case_papers_cancelled check (
    (state = 'cancelled') = (cancelled_at is not null)
    and (cancel_reason is null or char_length(btrim(cancel_reason)) between 3 and 400))
);
create unique index case_papers_one on docs.case_papers (case_id, party_id, kind);
create index case_papers_org on docs.case_papers (org_id, state);
create index case_papers_party on docs.case_papers (party_id);
create index case_papers_document on docs.case_papers (document_id);
create index case_papers_cancelled_by on docs.case_papers (cancelled_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('docs.issued_documents', 'marks', 'documentos', 'org_id', null, null, null, false),
  ('docs.case_papers', 'marks', 'documentos', 'org_id', 'case_id', 'documentos', null, false);

-- 0054 · a assinatura do cliente · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The client's signature on the papers OneJur issued (docs/PLANO.md 4.6; parity CA-049, CA-050, CA-054, CA-072).
--
--   docs.signature_envelopes  one request to sign one version of a paper, at the firm's signature account (ZapSign,
--                             D4Sign, or the development stand-in). Reserved before anything leaves (claim, then
--                             send); opened by docs.signature_open, which keeps each signer's address; read again by
--                             docs.signature_sync (a webhook, the poll, a person) and, once signed, its signed PDF
--                             kept with its hash. One that got no answer when opened is uncertain and is never
--                             opened again by itself; refused or expired never becomes signed; a new version of the
--                             paper takes a new envelope.
--   docs.simulated_envelopes  the signature platform's stand-in (SIGNATURES_SIMULATOR, never in production): what a
--                             vendor would keep of an envelope, so the client signs on a page of the stand-in and
--                             the worker reads it back as it would read ZapSign.
--
-- reserved   the envelope exists and docs.signature_open has it; nothing left yet (attempted_at marks the moment a
--            try was about to send it: a later try that finds it marked does not send again, it is uncertain);
-- open       the provider has it and waits for the signers; each signer's address is kept;
-- uncertain  the opening got no answer: whether the provider has it is not known, and a person decides;
-- failed     the provider refused it (the account's keys, a signer it cannot take): `problem` says how;
-- signed     every signer signed and the signed PDF is kept;
-- refused    a signer refused it at the provider;
-- expired    its deadline passed with a signature missing;
-- cancelled  a person of the firm cancelled it (the paper's cancel included); the provider is told by
--            docs.signature_cancel.
create table docs.signature_envelopes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  paper_id uuid not null,
  document_id uuid not null,
  method text not null,
  connection_id uuid,
  provider_id text,
  state text not null default 'reserved',
  signers jsonb not null default '[]'::jsonb,
  problem text,
  asked_by uuid references core.profiles (id) on delete set null,
  signed_file_id uuid,
  signed_sha256 text,
  signed_at timestamptz,
  attempted_at timestamptz,
  checked_at timestamptz,
  cancelled_by uuid references core.profiles (id) on delete set null,
  cancelled_at timestamptz,
  cancel_reason text,
  provider_told_at timestamptz,
  state_since timestamptz not null default now(),
  -- The instant of the row itself, not of its transaction: the newest request of a paper is read by it.
  created_at timestamptz not null default clock_timestamp(),
  unique (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (paper_id, org_id) references docs.case_papers (id, org_id) on delete cascade,
  foreign key (document_id, org_id) references docs.issued_documents (id, org_id),
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete set null (connection_id),
  foreign key (signed_file_id, org_id) references docs.files (id, org_id),
  constraint signature_envelopes_method check (method in ('zapsign', 'd4sign', 'simulador')),
  constraint signature_envelopes_provider check (provider_id is null or char_length(provider_id) between 1 and 200),
  constraint signature_envelopes_state check (
    state in ('reserved', 'open', 'uncertain', 'failed', 'signed', 'refused', 'expired', 'cancelled')),
  constraint signature_envelopes_opened check (state not in ('open', 'signed', 'refused', 'expired') or provider_id is not null),
  constraint signature_envelopes_signers check (jsonb_typeof(signers) = 'array' and octet_length(signers::text) <= 8000),
  constraint signature_envelopes_problem check (
    (state = 'failed') = (problem is not null) and (problem is null or problem ~ '^[a-z][a-z0-9_]{1,40}$')),
  constraint signature_envelopes_signed check (
    (state = 'signed') = (signed_file_id is not null and signed_at is not null)
    and (signed_sha256 is null or signed_sha256 ~ '^[0-9a-f]{64}$')),
  constraint signature_envelopes_cancelled check (
    (state = 'cancelled') = (cancelled_at is not null)
    and (cancel_reason is null or char_length(btrim(cancel_reason)) between 3 and 400))
);
-- One envelope alive per paper: a second request waits for the first to end.
create unique index signature_envelopes_live on docs.signature_envelopes (paper_id)
  where state in ('reserved', 'open');
create index signature_envelopes_case on docs.signature_envelopes (case_id, created_at desc);
create index signature_envelopes_org on docs.signature_envelopes (org_id, state);
create index signature_envelopes_paper on docs.signature_envelopes (paper_id, created_at desc);
create index signature_envelopes_document on docs.signature_envelopes (document_id);
create index signature_envelopes_connection on docs.signature_envelopes (connection_id);
create index signature_envelopes_signed_file on docs.signature_envelopes (signed_file_id);
create index signature_envelopes_asked_by on docs.signature_envelopes (asked_by);
create index signature_envelopes_cancelled_by on docs.signature_envelopes (cancelled_by);
create unique index signature_envelopes_provider_id on docs.signature_envelopes (method, provider_id)
  where provider_id is not null;
-- What docs.signature_poll asks again: the envelopes still open, by when they were last read.
create index signature_envelopes_to_poll on docs.signature_envelopes (checked_at nulls first) where state = 'open';

create table docs.simulated_envelopes (
  id text primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  external_id text not null,
  title text not null,
  status text not null default 'pending',
  signers jsonb not null,
  pdf bytea not null,
  created_at timestamptz not null default now(),
  constraint simulated_envelopes_id check (id ~ '^sim_[A-Za-z0-9_-]{16,40}$'),
  constraint simulated_envelopes_status check (status in ('pending', 'signed', 'refused', 'expired', 'cancelled')),
  constraint simulated_envelopes_signers check (jsonb_typeof(signers) = 'array' and jsonb_array_length(signers) between 1 and 20),
  constraint simulated_envelopes_pdf check (octet_length(pdf) between 1 and 10485760),
  constraint simulated_envelopes_title check (char_length(btrim(title)) between 1 and 200)
);
create index simulated_envelopes_org on docs.simulated_envelopes (org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('docs.signature_envelopes', 'marks', 'documentos', 'org_id', null),
  ('docs.simulated_envelopes', 'exempt', null, null,
   'the development stand-in of a signature platform, read only by its own page; what it changes reaches the case through docs.signature_sync');

-- 0026 · as custodias do advogado · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The two custodies of a lawyer (docs/PLANO.md 4.2 and 4.5; parity ID-059, ID-060; the owner, 2026-10-14 and
-- 2026-11-20). Each is a connection of that lawyer (core.connections with `custody` and `owner_id`, 0025), started only
-- by the lawyer for themself at aal2 (api.begin_custody), sealed only by its own door (worker.custody_store), never
-- read by the vault's general read nor resealed by a rotation, opened only for a use declared in the same call and
-- kept here, and ended at once by the lawyer, a sócio, who manages the firm, the lawyer leaving the firm or ceasing to
-- be one of its lawyers, or the system (the PSC or the court refused it, its certificate is gone, nothing opens its
-- seal any more).
--   cloud_signature  the authorization a lawyer gives OneJur at the PSC of their cloud certificate: a signature
--                    session's token, at most 7 days, never the certificate, its key or its factors; opened to test it
--                    once (authorization.check) or to sign the files of a package, named by their SHA-256.
--   court_login      the lawyer's login and password at a court's system, sealed with COURT_LOGIN_PUBLIC_KEYS so only
--                    OneJur's browser (COURT_LOGIN_KEYS) opens it; opened to test it (login.check) or for a batch the
--                    lawyer approved (filing.batch). Never a second factor's seed nor a certificate: the court's code
--                    is typed by the lawyer at each batch (custody.batch_codes).

-- Every opening of a custody, with what it was declared for and what came of it. The connection may go (the lawyer's
-- account deleted); the use stays, as the firm's record, with the seal it opened.
create table core.custody_uses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  connection_id uuid references core.connections (id) on delete set null,
  owner_id uuid references core.profiles (id) on delete set null,
  custody text not null,
  provider text not null,
  purpose text not null,
  subject_id uuid,
  case_id uuid,
  seal_id uuid not null,
  document_hashes text[] not null default '{}',
  status text not null default 'opened',
  error_code text,
  item_count integer,
  opened_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint custody_uses_custody check (custody in ('cloud_signature', 'court_login')),
  constraint custody_uses_purpose check (
    (custody = 'cloud_signature' and purpose in ('authorization.check', 'filing.package'))
    or (custody = 'court_login' and purpose in ('login.check', 'filing.batch'))),
  constraint custody_uses_documents check (
    cardinality(document_hashes) <= 200
    and array_to_string(document_hashes, ',') ~ '^([0-9a-f]{64}(,[0-9a-f]{64})*)?$'
    and (custody = 'cloud_signature') = (cardinality(document_hashes) > 0)),
  constraint custody_uses_subject check (purpose in ('authorization.check', 'login.check') or subject_id is not null),
  constraint custody_uses_status check (status in ('opened', 'done', 'failed')),
  constraint custody_uses_finished check ((status = 'opened') = (finished_at is null)),
  constraint custody_uses_error check (
    (status = 'failed') = (error_code is not null) and (error_code is null or error_code ~ '^[a-z][a-z0-9_]{1,63}$')),
  constraint custody_uses_count check (item_count is null or item_count between 0 and 10000)
);
create index custody_uses_org on core.custody_uses (org_id, opened_at desc);
create index custody_uses_connection on core.custody_uses (connection_id, opened_at desc);
create index custody_uses_seal on core.custody_uses (seal_id) where purpose = 'authorization.check';

-- The court's code a lawyer typed for a batch, sealed to that batch for OneJur's browser, handed once and gone within
-- two minutes (custody.code_expire): never kept beyond the batch that asked for it.
create table custody.batch_codes (
  batch_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  connection_id uuid not null,
  key_version integer not null,
  ephemeral_key text not null,
  iv text not null,
  ciphertext text not null,
  auth_tag text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 minutes',
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete cascade,
  constraint batch_codes_version check (key_version between 1 and 9999),
  constraint batch_codes_ephemeral check (ephemeral_key ~ '^[A-Za-z0-9+/]{43}=$'),
  constraint batch_codes_iv check (iv ~ '^[A-Za-z0-9+/]{16}$'),
  constraint batch_codes_ciphertext check (ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$' and char_length(ciphertext) between 4 and 400),
  constraint batch_codes_tag check (auth_tag ~ '^[A-Za-z0-9+/]{22}==$'),
  constraint batch_codes_life check (expires_at > created_at and expires_at <= created_at + interval '2 minutes')
);
create index batch_codes_connection on custody.batch_codes (connection_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.custody_uses', 'marks', 'conexoes', 'org_id', null),
  ('custody.batch_codes', 'exempt', null, null, 'a court''s code that lives two minutes and that no screen reads');

-- 0025 · o cofre e as conexoes do escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's accounts at its vendors and the vault that keeps their tokens (docs/PLANO.md 4.2; parity ID-045, ID-058).
-- A connection is one account of a firm at one vendor (its WhatsApp Business account, its signature platform, its
-- calendar). What OneJur needs to act on that account is a vendor's API token, and only that: a lawyer's password,
-- PIN, second-factor seed or certificate is never stored (private.is_credential_name refuses the names in what is
-- sealed and in the details kept beside it, and a catalog test refuses such a column in every schema). The two
-- custodies of a lawyer (parity ID-059, ID-060; owner, 2026-10-14) are connections of that lawyer, marked by `custody`
-- and `owner_id`, entered only by their own doors.
--
--   core.connections  the account: vendor, label, status, validity, details that are no secret. Read through
--                     api.firm_connections_view (who manages the firm; a custody also by its lawyer and the sócios).
--   custody.secrets   the token, sealed outside the database: AES-256-GCM with VAULT_KEYS ('vault'), or, for the
--                     lawyer's court login, X25519 and AES-256-GCM with COURT_LOGIN_PUBLIC_KEYS ('court'), whose
--                     private keys only OneJur's browser holds. No role reads the table, not even the server's or the
--                     worker's: the definer functions are the only door, and every read through them is recorded
--                     with its purpose. Out of the nightly copy and of every copy OneJur makes (D46).

create schema if not exists custody;
revoke all on schema custody from public;
comment on schema custody is
  'The vault (docs/PLANO.md 4.2): sealed tokens. Not exposed; no login role reads it; only definer functions enter.';

-- pending       started by a person of the firm, its token not sealed yet;
-- connected     its token is sealed and in use;
-- error         the last call with it failed (last_error says how, as a short code);
-- expired       its validity ended: the token was discarded;
-- disconnected  somebody ended it: the token was discarded.
create table core.connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  provider text not null,
  external_id text,
  label text not null,
  status text not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  last_used_at timestamptz,
  last_error text,
  custody text,
  owner_id uuid references core.profiles (id) on delete cascade,
  connected_by uuid,
  connected_at timestamptz,
  disconnected_by uuid,
  disconnected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint connections_account unique nulls not distinct (org_id, provider, external_id, owner_id),
  constraint connections_provider check (provider ~ '^[a-z][a-z0-9_.-]{1,39}$'),
  constraint connections_external check (external_id is null or char_length(external_id) between 1 and 200),
  constraint connections_label check (char_length(btrim(label)) between 1 and 120),
  constraint connections_status check (status in ('pending', 'connected', 'error', 'expired', 'disconnected')),
  constraint connections_metadata check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 8000),
  constraint connections_error check (last_error is null or last_error ~ '^[a-z][a-z0-9_]{1,63}$'),
  constraint connections_custody check (custody is null or custody in ('cloud_signature', 'court_login')),
  constraint connections_custody_owner check ((custody is null) = (owner_id is null)),
  constraint connections_ended check ((status = 'disconnected') = (disconnected_at is not null))
);
create index connections_org on core.connections (org_id, provider);
create index connections_owner on core.connections (owner_id) where owner_id is not null;
create index connections_expiring on core.connections (expires_at)
  where status in ('connected', 'error') and expires_at is not null;

-- One sealed token per connection. `scheme` says how it was sealed: 'vault' (AES-256-GCM, VAULT_KEYS of the app and
-- the worker, rewrapped when a new key comes) or 'court' (an X25519 exchange with the ephemeral public key kept here,
-- then AES-256-GCM; never rewrapped: a private key taken out ends the logins it opened). seal_id names the seal: a
-- new token is a new seal, a rewrap under a newer key keeps it.
create table custody.secrets (
  connection_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  scheme text not null default 'vault',
  key_version integer not null,
  iv text not null,
  ciphertext text not null,
  auth_tag text not null,
  ephemeral_key text,
  seal_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  rewrapped_at timestamptz,
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete cascade,
  constraint secrets_scheme check (scheme in ('vault', 'court')),
  constraint secrets_ephemeral check ((scheme = 'court') = (ephemeral_key is not null)),
  constraint secrets_ephemeral_form check (ephemeral_key is null or ephemeral_key ~ '^[A-Za-z0-9+/]{43}=$'),
  constraint secrets_version check (key_version between 1 and 9999),
  constraint secrets_iv check (iv ~ '^[A-Za-z0-9+/]{16}$'),
  constraint secrets_ciphertext check (ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$' and char_length(ciphertext) between 4 and 24000),
  constraint secrets_tag check (auth_tag ~ '^[A-Za-z0-9+/]{22}==$')
);
create index secrets_version on custody.secrets (scheme, key_version);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.connections', 'marks', 'conexoes', 'org_id', null),
  ('custody.secrets', 'exempt', null, null, 'the sealed tokens, which no screen reads; a seal stored or discarded moves its connection, which moves conexoes');

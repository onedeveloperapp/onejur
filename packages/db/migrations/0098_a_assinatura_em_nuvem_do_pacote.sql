-- 0098 · a assinatura em nuvem do pacote · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The lawyer's cloud signature and the signed files of a package (docs/PLANO.md F6; parity TB-074, TB-075, TB-076;
-- the owner of ONE, 2026-10-14 and 2026-10-15; custody 1):
--
--   core.lawyer_cpfs        the CPF a lawyer declares as theirs: a PSC's certificate is taken only when it is this
--                           person's, read from the certificate itself, never from what the PSC says alone.
--   core.psc_pending        an authorization the lawyer started at a PSC and has not come back from: the state that
--                           matches the PSC's answer (kept only as its hash) and the PKCE verifier, which never leaves
--                           the server; gone in ten minutes, or once used.
--   filing.package_items    gains the attached signature (.p7s) of each file, where the court's system takes each file
--                           already signed (the Projudi of the TJGO): who signed and with which certificate.
create table core.lawyer_cpfs (
  user_id uuid primary key references core.profiles (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  cpf text not null,
  declared_at timestamptz not null default now(),
  constraint lawyer_cpfs_cpf check (cpf ~ '^[0-9]{11}$')
);
create index lawyer_cpfs_org on core.lawyer_cpfs (org_id);

create table core.psc_pending (
  state_hash bytea primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  connection_id uuid not null,
  provider text not null,
  verifier text not null,
  expires_at timestamptz not null default now() + interval '10 minutes',
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete cascade,
  constraint psc_pending_provider check (provider ~ '^[a-z][a-z0-9]{1,30}$'),
  constraint psc_pending_verifier check (verifier ~ '^[A-Za-z0-9_-]{43,128}$')
);
create index psc_pending_user on core.psc_pending (user_id);
create index psc_pending_connection on core.psc_pending (connection_id, org_id);

alter table filing.package_items add column signed_file_id uuid,
  add column signed_by uuid references core.profiles (id) on delete set null,
  add column signed_serial text,
  add column signed_at timestamptz,
  add constraint package_items_signed_file foreign key (signed_file_id, org_id) references docs.files (id, org_id)
    on delete set null (signed_file_id),
  add constraint package_items_signed check ((signed_file_id is null) = (signed_at is null));
create index package_items_signed_file on filing.package_items (signed_file_id, org_id);
create index package_items_signed_by on filing.package_items (signed_by);

-- The last time signing a package's files failed, and why: never asked again within the hour, so a refusal of the PSC
-- does not repeat in a loop; a new authorization asks again at once.
alter table filing.packages add column sign_failed_at timestamptz,
  add column sign_failure text,
  add constraint packages_sign_failure check (sign_failure is null or sign_failure ~ '^[a-z_]{2,40}$');

insert into ref.work_kinds (kind, minutes, description) values
  ('filing.package_signed', 10, 'Assinou os arquivos do pacote com a assinatura em nuvem do advogado.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('core.lawyer_cpfs', 'marks', 'equipe', 'org_id', null, null, null, false),
  ('core.psc_pending', 'exempt', null, 'org_id', null, null, 'An authorization in course for ten minutes, read only by the return from the PSC.', false);

insert into ops.sources (source, concurrency) values ('psc', 2) on conflict (source) do nothing;

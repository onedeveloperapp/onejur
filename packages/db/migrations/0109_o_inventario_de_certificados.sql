-- 0109 · o inventario de certificados · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The certificates a lawyer files with by hand or through their extension (parity TB-077; docs/PLANO.md F6): per court
-- system, the kind of certificate, who issued it, until when the lawyer says it is valid, the checks of their own
-- computer done (access, the signer, the validity, and the PJe's authenticator) and the day they last checked it.
-- Nothing of the certificate itself is ever kept: no file, no key, no PIN; the lawyer is told before it ends.
--   filing.certificate_inventory  one line per lawyer and system.
create table filing.certificate_inventory (
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  system text not null,
  kind text not null,
  issuer text,
  valid_until date,
  checks text[] not null default '{}',
  station_checked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id, system),
  constraint certificate_inventory_system check (system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  constraint certificate_inventory_kind check (kind in ('a1', 'a3_token', 'a3_card', 'cloud')),
  constraint certificate_inventory_issuer check (issuer is null or (char_length(btrim(issuer)) between 2 and 80
    and issuer !~ '[[:cntrl:]]')),
  constraint certificate_inventory_checks check (checks <@ array['access', 'signer', 'validity', 'authenticator']::text[])
);
create index certificate_inventory_user on filing.certificate_inventory (user_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('filing.certificate_inventory', 'marks', 'protocolo', 'org_id', null, null, null, true);

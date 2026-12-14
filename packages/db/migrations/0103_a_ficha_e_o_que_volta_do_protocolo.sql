-- 0103 · a ficha e o que volta do protocolo · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The third way and what comes back of a filing (parity TB-080 to TB-083; docs/PLANO.md F6): the sheet of who files by
-- hand is a read opened on request (api.package_sheet); a court's screen that refuses a claimant with no e-mail and
-- mobile holds the package until the case has them; a package ready for days with no filing reminds its lawyers on
-- the bell, on a business day, a few rounds at most; and a filing refused, failed or not read waits for a person.
--   filing.packages  gains when it was ready, and how many reminders its lawyers had.
alter table filing.packages
  add column ready_at timestamptz,
  add column waits_told int not null default 0,
  add column waits_told_at timestamptz,
  add constraint packages_waits check (waits_told between 0 and 20);
create index packages_waiting on filing.packages (ready_at) where status = 'built' and ready_at is not null;

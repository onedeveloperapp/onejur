-- 0134 · o canal do tribunal pelo mni · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The court's channel for machines, the MNI, through which OneJur files a batch a lawyer approved where the court
-- granted the firm its credential (the owner, 2026-12-15, D53; parity TB-009, TB-078, TB-A01). The credential is a
-- connection of the firm (`mni.<court>`, no owner), sealed with the browser's public key by a door of its own
-- (worker.mni_credential_store): the manifestante's identifier and password, or the firm's own e-CNPJ A1 as the TLS
-- client certificate. Never a lawyer's login, never a lawyer's certificate.
--   ref.machine_channels  the address of the court's homologation: the only one a run outside production reaches
--                         (the stand-in where none is given), never the production one;
--   filing.batches        the way 'mni';
--   core.custody_uses     each opening of the firm's MNI credential, kept with its batch ('mni', 'filing.mni').
alter table ref.machine_channels
  add column homologation_endpoint text,
  add constraint machine_channels_homologation
    check (homologation_endpoint is null or homologation_endpoint ~ '^https://');

alter table filing.batches
  drop constraint batches_way,
  add constraint batches_way check (way in ('browser', 'extension', 'test_court', 'mni'));

alter table core.custody_uses
  drop constraint custody_uses_custody,
  drop constraint custody_uses_purpose,
  add constraint custody_uses_custody check (custody in ('cloud_signature', 'court_login', 'mni')),
  add constraint custody_uses_purpose check (
    (custody = 'cloud_signature' and purpose in ('authorization.check', 'filing.package'))
    or (custody = 'court_login' and purpose in ('login.check', 'filing.batch'))
    or (custody = 'mni' and purpose = 'filing.mni'));

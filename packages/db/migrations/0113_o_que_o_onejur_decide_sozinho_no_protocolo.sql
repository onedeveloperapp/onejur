-- 0113 · o que o onejur decide sozinho no protocolo · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- What OneJur decides alone in filing (docs/PLANO.md F6; parity TB-113; the owner of ONE, 2026-10-14: OneJur decides by
-- default and each firm chooses, decision by decision, to have a person decide): the court's system OneJur names is
-- approved at once where the firm leaves it to OneJur (court_system), and the files of a package are signed by OneJur
-- only where the firm lets it (sign_package), else when a lawyer of the lawsuit asks it.
--
--   filing.packages  gains sign_asked_by and sign_asked_at: the lawyer who asked OneJur to sign the package's files
--                    with their cloud signature, where the firm keeps that a person's; asked again after a new build.
alter table filing.packages
  add column sign_asked_by uuid references core.profiles (id) on delete set null,
  add column sign_asked_at timestamptz,
  add constraint packages_sign_asked check (sign_asked_by is null or sign_asked_at is not null);
create index packages_sign_asked_by on filing.packages (sign_asked_by);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.system_approved', 2, 'Aprovou o sistema do tribunal que nomeou, onde o escritório deixa isso ao OneJur.');

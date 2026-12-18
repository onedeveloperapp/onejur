-- 0158 · formas_ligadas_ao_cadastrar · onejur-simuladores · 2026-12-18
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

--
-- The ways of the pattern turned on as OneJur registers a court's system, before the court's written rules are read
-- (the user for the owner, 2026-12-18, after 0157 kept them off: "pode ligar as formas antes de ler as regras"). A row
-- OneJur registered by itself (found_at) may have its ways on with no rule read; once an operator saves it, found_at is
-- cleared and the rule and the day it was read are asked as for every other row. A row registered with its ways off
-- gets the pattern's now: OneJur's browser and the extension where the login is a password, the extension alone where
-- it is the certificate.
alter table ref.screen_systems drop constraint screen_systems_rule;
alter table ref.screen_systems add constraint screen_systems_rule
  check (cardinality(ways) = 0 or found_at is not null or (rule_note is not null and rule_read_on is not null));

update ref.screen_systems
set ways = case when login_kind = 'certificate' then array['extension'] else array['browser', 'extension'] end::text[]
where found_at is not null and cardinality(ways) = 0;

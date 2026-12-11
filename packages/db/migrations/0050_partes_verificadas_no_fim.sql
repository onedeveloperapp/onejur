-- 0050 · partes verificadas no fim · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The person of a party is checked at the end of the transaction: when a firm goes, its people and its cases go in the
-- same cascade, and the person's row may leave before the case's parties do. A person who is still a party of a case
-- that stays is refused all the same, at commit.
alter table cases.parties drop constraint parties_person_id_org_id_fkey;
alter table cases.parties
  add constraint parties_person_id_org_id_fkey foreign key (person_id, org_id) references core.people (id, org_id)
  deferrable initially deferred;

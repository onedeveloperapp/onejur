-- 0089 · as fontes assumidas pelo advogado · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The sources a lawyer takes on for the version they read (parity IA-041; the owner of ONE, 2026-11-25): a sócio or an
-- advogado confirms, with the list on screen, that the citations the library does not answer for are theirs to answer
-- for in this version; who, when and which stay with the version, and the gate lets it through for them. A new
-- version is read again and held until somebody takes on its own. OneJur never takes a source on.
alter table lawsuits.piece_versions
  add column assumed jsonb,
  add constraint piece_versions_assumed check (assumed is null or (jsonb_typeof(assumed) = 'object'
    and jsonb_typeof(assumed -> 'keys') = 'array'));

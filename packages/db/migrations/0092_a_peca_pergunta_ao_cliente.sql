-- 0092 · a peca pergunta ao cliente · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- OneJur asks the client what the petition lacks, and writes it again when the account changes (parity IA-042,
-- IA-043; the owner of ONE, 2026-11-03: a person is asked only what only they know). What a version of OneJur's leaves
-- to complete is asked of the client as a round of the account's questions (codes peca_1 to peca_5), on the link and in
-- the conversation; the answers make the account's order be written again, and a piece of OneJur's still with something
-- to complete, untouched by a person, older than that change, is written again once per change.
alter table cases.answers drop constraint answers_code;
alter table cases.answers add constraint answers_code check (code in ('aviso', 'solucao', 'chegada', 'assistencia',
  'gastos', 'consequencias', 'parte', 'pedido') or code ~ '^peca_[1-5]$');
alter table lawsuits.pieces
  add column asked_version int,
  add column redone_for timestamptz;

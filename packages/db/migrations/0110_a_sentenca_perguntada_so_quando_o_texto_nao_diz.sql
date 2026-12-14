-- 0110 · a sentenca perguntada so quando o texto nao diz · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- Whether a decision is the lawsuit's judgment (parity TB-028; sentenca-v1; the owner of ONE, 2026-11-05: the person is
-- asked only when the words do not say it): a publication triaged as a decision that the rules could not read as a
-- judgment, nor as anything else, is asked of the firm once; the answer is kept on the publication, and a yes becomes
-- the lawsuit's sentence, with the result the person gives, and everything a sentence brings.
--   lawsuits.publications  gains the answer and who gave it.
alter table lawsuits.publications
  add column judgment_asked_at timestamptz,
  add column judgment boolean,
  add column judgment_by uuid references core.profiles (id) on delete set null,
  add column judgment_at timestamptz;
create index publications_judgment_by on lawsuits.publications (judgment_by);

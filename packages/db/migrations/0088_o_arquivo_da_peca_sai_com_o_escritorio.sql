-- 0088 · o arquivo da peca sai com o escritorio · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- A firm deleted takes its files with it (parity ID-047, the deletion of an account): the PDF of an issued piece and
-- the document of a request for a model named their file with no action on delete, so the cascade from the firm met
-- the file before the row that named it and stopped. Each now lets its file go, keeping its firm.
alter table lawsuits.pieces
  drop constraint pieces_file_id_org_id_fkey,
  add constraint pieces_file foreign key (file_id, org_id) references docs.files (id, org_id) on delete set null (file_id);
alter table docs.model_imports
  drop constraint model_imports_file,
  add constraint model_imports_file foreign key (file_id, org_id) references docs.files (id, org_id)
    on delete set null (file_id);

-- 0048 · apagar os dados de teste · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- Erasing a test firm's data to test again (docs/PLANO.md F1; parity ID-046, OP-043, OP-A14; ONE's 0161; D44, accepted
-- 2026-12-10: only in a firm the operator marked as a test firm). Who decides for the firm takes away the work of the
-- firm (its cases, clients, conversations, publications, deadlines, hearings and imports, as each phase brings them)
-- and keeps the accounts, the team, the configuration, the library, the connections, the books, the documents issued
-- and the trail.
--
--   ops.mark_sources.test_data  the table holds work a test erases (api.clear_test_data), by its firm_column. Each
--                               phase that creates such a table declares it here, in the same migration; a table it
--                               does not declare is kept.
alter table ops.mark_sources
  add column test_data boolean not null default false,
  add constraint mark_sources_test_data check (not test_data or firm_column is not null);

update ops.mark_sources set test_data = true where table_name = 'ops.import_batches';

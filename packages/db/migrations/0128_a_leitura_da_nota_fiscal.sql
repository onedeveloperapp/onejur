-- 0128 · a leitura da nota fiscal · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The invoice the firm issued for a fee received, read by OneJur from its PDF or its photo (docs/PLANO.md F10; FI-073;
-- task financeiro.nota.leitura): ai.document_reads takes the reading `invoice`, asked only through the books
-- (api.fin_invoice_read) by who enters in them, read by the generic reading of F2 and kept by the rule
-- @onejur/rules/nota-fiscal. The list keeps every reading 0127 left (finance_document, the books' document of a bill
-- or an entry), so a later migration that adds one names them all again.
alter table ai.document_reads
  drop constraint document_reads_reading,
  add constraint document_reads_reading check (reading in (
    'identity', 'address_proof', 'filing_receipt', 'case_cost', 'firm_paper', 'finance_document', 'invoice'));

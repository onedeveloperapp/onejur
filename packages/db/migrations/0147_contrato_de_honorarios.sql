-- 0147 · contrato_de_honorarios · onejur-simuladores · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The fee contract a client signs with their power of attorney (CA-047, FI-043; the user, 2026-12-17: the setup asked
-- the fees, and no contract ever reached the client to sign): a paper of the case, issued only from the firm's own
-- default model of a contract (OneJur writes no contract of its own), signed by the case's first claimant. Once it is
-- signed, the case's fees are the firm's terms in force (worker.signature_signed already reads this kind).
alter table docs.case_papers drop constraint case_papers_kind;
alter table docs.case_papers add constraint case_papers_kind check (kind in ('power_of_attorney', 'fee_contract'));

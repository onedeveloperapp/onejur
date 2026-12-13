-- 0085 · o papel do modelo do escritorio · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- A paper of a case written from the firm's own model (parity IA-053, CA-047): besides the claimant's CPF and address
-- and a signer of the firm, it may wait for each fact a mark of the firm's model asks (the claimant's nationality,
-- marital status, profession, birth, e-mail or telephone; the lawsuit's opponent or subject, which the planned lawsuit
-- brings). The model it was written from is kept on the paper (`escritorio-<id>`, or the platform's text).
alter table docs.case_papers drop constraint case_papers_missing;
alter table docs.case_papers add constraint case_papers_missing check (
  (state = 'incomplete') = (missing is not null and cardinality(missing) > 0)
  and (missing is null or missing <@ array['grantor_cpf', 'grantor_address', 'attorneys', 'grantor_nationality',
    'grantor_marital_status', 'grantor_profession', 'grantor_birth', 'grantor_email', 'grantor_phone', 'opponent',
    'subject']));

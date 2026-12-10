-- 0021 · as contas sem escritorio e o papel de operador · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The operator role, given and taken by another operator (parity OP-001; D4): each row keeps who gave it, when and the
-- note, and who took it away; the first operator is born by SQL run as postgres. The accounts with no firm
-- (OP-006) are read by admin.accounts, with no table of their own.
alter table ops.operators add column note text not null default '';
alter table ops.operators add column removed_by uuid references core.profiles (id) on delete set null;
alter table ops.operators add constraint operators_note check (char_length(note) <= 500);

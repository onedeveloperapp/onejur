-- 0068 · a triagem pelo roteiro da area · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The triage of a new contact by the script of a firm's own area (parity AT-029; the owner, 2026-11-20): where it stands
-- in the conversation (the area and the version of its script, the kind of case, the answers, what was asked last and
-- how many replies to it were not understood, the client's name and the step), kept beside the turn's own state.
alter table msg.conversation_flow add column area_intake jsonb;
alter table msg.conversation_flow add constraint flow_area_intake check (area_intake is null
  or (jsonb_typeof(area_intake) = 'object' and octet_length(area_intake::text) <= 8192));
alter table msg.conversation_flow drop constraint flow_path;
alter table msg.conversation_flow add constraint flow_path check (path is null
  or path in ('new', 'case', 'team', 'referred', 'triage'));

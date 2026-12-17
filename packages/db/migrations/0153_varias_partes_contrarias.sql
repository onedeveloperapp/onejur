-- 0153 · varias_partes_contrarias · onejur-simuladores · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).
--
-- A lawsuit against more than one opposing party (the user, 2026-12-17: "deve ser possível adicionar mais de 1 parte
-- contrária"): the first stays in opponent_name and opponent_doc, which every reader of "the opponent" keeps reading
-- (the DJEN's lookup, the fingerprint, what is still owed), and the others follow it, in order, in other_opponents,
-- each with its name and its CPF or CNPJ, as "Editar processo" writes them (api.lawsuit_save checks each). The
-- petition, the filing sheet, the court's screen, the MNI and the hearing's guide read the whole list.
alter table lawsuits.lawsuits
  add column other_opponents jsonb not null default '[]'::jsonb,
  add constraint lawsuits_other_opponents check (
    jsonb_typeof(other_opponents) = 'array' and jsonb_array_length(other_opponents) <= 9
    and (jsonb_array_length(other_opponents) = 0 or opponent_name is not null));

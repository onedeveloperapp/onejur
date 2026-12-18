-- 0157 · sistema_de_tela_identificado · onejur-simuladores · 2026-12-18
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

--
-- A court's screen system OneJur identified in a lawsuit and registered by itself (the user for the owner, 2026-12-18:
-- a court not yet registered is registered on identifying it, in the pattern of the Projudi of TJBA). found_at says
-- when, and that the court's written rules are still to be read: the ways of the pattern wait for an operator to read
-- them and turn them on in /admin/tribunais (no way before the rule was read, 2026-10-15 and 2026-11-20), which clears
-- it. The key now takes every court of ref.courts (pje-trf1, pje-trt10).
alter table ref.screen_systems add column found_at timestamptz;

alter table ref.screen_systems drop constraint screen_systems_key;
alter table ref.screen_systems add constraint screen_systems_key check (key ~ '^[a-z]+-[a-z0-9]{3,6}$');

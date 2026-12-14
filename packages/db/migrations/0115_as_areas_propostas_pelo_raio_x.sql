-- 0115 · as areas propostas pelo raio-x · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The areas OneJur proposes in the firm's setup from what the DJEN published of its registrations at the bar
-- (docs/PLANO.md F6; parity TB-035; the owner of ONE, 2026-11-20, the step "Como trabalha"): when a person of a firm
-- that has not said its areas gives their registration, OneJur reads the DJEN of the last 30 days for it, counts only,
-- and the step proposes the areas its lawsuits tell (the rule areas-v1), each marked as OneJur's proposal.
--
--   ops.djen_xrays  gains org_id, the firm whose setup asked it (none for the operator's), and areas, the proposal of
--                   areas its lawsuits tell; a firm's X-ray marks the firm's setup, and a test erases it.
alter table ops.djen_xrays
  add column org_id uuid references core.firms (id) on delete cascade,
  add column areas jsonb,
  add constraint djen_xrays_areas check (areas is null or jsonb_typeof(areas) = 'array');
create index djen_xrays_org on ops.djen_xrays (org_id) where org_id is not null;

update ops.mark_sources set state = 'marks', topic = 'configuracao', firm_column = 'org_id', reason = null,
  test_data = true
where table_name = 'ops.djen_xrays';

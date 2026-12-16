-- 0135 · simuladores-por-escritorio · onejur-simuladores · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The simulators of a firm (the user, 2026-12-16: "simulador só quando pelo superadmin for habilitado"). Outside
-- production a firm's work runs on the real vendors, as in production: the DJEN, the courts' screens and channels, the
-- AI, the signature platform, the PSC, the calendar, WhatsApp. Only the operator turns a firm's simulators on, in its
-- dossier, with a note for the trail (admin.set_firm_stand_ins); then each stand-in the environment offers takes its
-- vendor's place for that firm, as it did for every firm before. The switch lives once, on the firm itself
-- (core.firms.stand_ins_since: every firm has its row, with or without what it may), and production never honours it
-- (apps/web/src/infra/stand-in.ts).
alter table core.firms add column stand_ins_since timestamptz;

-- A firm that exists now ran on the simulators, and an invented firm of a walk may hold a registration at the bar that
-- is a real lawyer's: each keeps its simulators until the operator turns them off. A firm made after starts real.
update core.firms set stand_ins_since = now();

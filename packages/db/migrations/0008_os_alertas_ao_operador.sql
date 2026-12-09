-- 0008 · os alertas ao operador · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The tick looks every minute for the alerts not yet told (docs/PLANO.md 4.5): one probe of this index when none is
-- open, however many windows the table keeps.
create index alerts_open on ops.alerts (window_start) where sent_at is null;

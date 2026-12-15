-- 0122 · a leitura das metricas do projeto · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The project's metrics read by the copies' process (docs/PLANO.md 4.5, "A batida": "o swap e a espera no pool, que o
-- `copias` lê das métricas do projeto"; parity OP-052): a periodic kind of the lane copias, every ten minutes, its
-- schedule off until a copies' service starts in the environment (worker.copias_started turns it on), so an
-- environment with no copies never alerts that this reading is late.
insert into ops.job_kinds (kind, lane, trigger, lease_seconds, max_attempts, backoff_seconds) values
  ('ops.metrics_read', 'copias', 'P', 60, 2, '{120}')
on conflict (kind) do nothing;
insert into ops.schedules (kind, cadence, next_run, enabled) values
  ('ops.metrics_read', interval '10 minutes', now(), false)
on conflict (kind) do nothing;

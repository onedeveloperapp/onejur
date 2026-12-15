-- 0126 · os relatorios e o fechamento dos livros · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The books' reports, the closing of a month, the accountant and the books' edges (docs/PLANO.md F10; FI-012, FI-013,
-- FI-067 to FI-076, FI-079, FI-080, FI-082, FI-088): every table they need is 0123's. What this adds is when two of the
-- books' periodic kinds run, before the generated seed writes the rest of their declaration
-- (apps/web/src/domains/financeiro/work/kinds.relatorios.ts), since that seed sets only the cadence of a schedule:
--
--   fin.close_months   OneJur closes the month before on the 25th at 9h of Brasília (12h UTC), monthly, in the
--                      maintenance lane (the rule fechamento-do-mes-v1; each run sets the next on the 25th again, so a
--                      late run never moves the day).
--   fin.reconcile      the books' nightly check, at 00:20 of Brasília (03:20 UTC), daily: every account's state written
--                      again and what drifted counted; every person's client state written again (a bill becomes late
--                      with the day alone).
insert into ops.job_kinds (kind, lane, trigger, lease_seconds, max_attempts, backoff_seconds) values
  ('fin.close_months', 'maintenance', 'P', 300, 3, '{600,3600}'),
  ('fin.reconcile', 'maintenance', 'P', 600, 3, '{600,3600}')
on conflict (kind) do nothing;

insert into ops.schedules (kind, cadence, next_run, enabled) values
  ('fin.close_months', interval '1 month',
    case
      when now() < (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '24 days 9 hours')
                     at time zone 'America/Sao_Paulo'
        then (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '24 days 9 hours')
               at time zone 'America/Sao_Paulo'
      else (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month 24 days 9 hours')
             at time zone 'America/Sao_Paulo'
    end,
    true),
  ('fin.reconcile', interval '1 day',
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '1 day 20 minutes')
      at time zone 'America/Sao_Paulo',
    true)
on conflict (kind) do nothing;

-- The tables partitioned by month (rule 4), written once and never over a value the operator changed since. The
-- trail keeps every month until the owner sets its term (D10); the entries, 12 months (D10's recommendation, until
-- the lawyer confirms it before F9); the runs of the jobs, 30 days; the usage events, 13 months (parity OP-035).
insert into ref.partitions (table_name, months_ahead, keep, description) values
  ('ops.audit_events', 3, null, 'A trilha do que foi feito; guardada até o dono definir o prazo (D10).'),
  ('ops.access_events', 3, interval '12 months', 'A trilha de entradas; 12 meses, o recomendado em D10 (o mínimo do Marco Civil é 6), até o jurídico confirmar antes de F9.'),
  ('ops.job_runs', 3, interval '30 days', 'O registro de cada execução de um trabalho.'),
  ('analytics.usage_events', 3, interval '13 months', 'Os eventos de uso da plataforma, sem nada de ninguém; o resumo diário fica.')
on conflict (table_name) do nothing;

-- The tables partitioned by month (rule 4), written once and never over a value the operator changed since. The
-- trail keeps every month until the owner sets its term (D10); the runs of the jobs, 30 days.
insert into ref.partitions (table_name, months_ahead, keep, description) values
  ('ops.audit_events', 3, null, 'A trilha do que foi feito; guardada até o dono definir o prazo (D10).'),
  ('ops.job_runs', 3, interval '30 days', 'O registro de cada execução de um trabalho.')
on conflict (table_name) do nothing;

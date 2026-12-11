-- The tables partitioned by month (rule 4): how many months ahead exist, and the class of data each one is (its term is
-- the class's, ops.retention_policies).
insert into ref.partitions (table_name, months_ahead, retention_class, description) values
  ('ops.audit_events', 3, 'auditoria', 'A trilha do que foi feito.'),
  ('ops.access_events', 3, 'entradas', 'A trilha de entradas.'),
  ('ops.job_runs', 3, 'execucoes', 'O registro de cada execução de um trabalho.'),
  ('analytics.usage_events', 3, 'eventos_de_uso', 'Os eventos de uso da plataforma, sem nada de ninguém; o resumo diário fica.')
on conflict (table_name) do update set retention_class = excluded.retention_class, description = excluded.description;

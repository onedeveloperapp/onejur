-- The months of the partitioned tables are made and dropped by the worker alone.
grant execute on function worker.partitions() to app_worker;

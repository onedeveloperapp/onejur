-- The queue and the retention in the operator's console (parity OP-042, OP-053).
grant execute on function
  admin.jobs_console(),
  admin.retry_dead_jobs(text, text),
  admin.discard_dead_jobs(text, text, text),
  admin.retention()
to operator;

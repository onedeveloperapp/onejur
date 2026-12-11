-- The firm's files: a person reserves and finishes an upload through the api functions and reads the rows under the
-- policies (grants/ops/families.sql); the worker measures, expires, takes back and removes through its own.
grant select on ref.file_purposes to authenticated, operator, app_server, app_worker;
grant execute on function api.file_reserve(text, text, text, bigint), api.file_finish(uuid) to authenticated;
grant execute on function
  worker.file_measuring(uuid),
  worker.file_measured(uuid, text, bigint, text, integer, text, integer, integer),
  worker.reservation_expire(uuid),
  worker.file_take_back(uuid),
  worker.storage_removable(text, text[])
to app_worker;

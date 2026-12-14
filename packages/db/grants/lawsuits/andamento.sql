-- The course of each lawsuit (parity TB-061): a person asks a reading and says they saw the movements through api; the
-- worker reads.
grant execute on function api.course_read_now(uuid), api.movements_seen(uuid) to authenticated;
grant execute on function worker.course_target(uuid), worker.course_saved(uuid, text, jsonb, text),
  worker.course_stand_in(text), worker.reconcile_read_course()
to app_worker;

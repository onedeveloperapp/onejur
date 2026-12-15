-- The people who work in the firm and the month's payroll (docs/PLANO.md F11; parity TR-059, TR-061 to TR-063, TR-065,
-- TR-066): the Time read by every person of the firm through api (its CPF, document and reason of an exit only to who
-- manages the team, so the table grants every column but those), the payroll's months and lines only to who reads the
-- books under their policy; every write through the api commands below, the reading's lines by the worker's apply, and
-- the end of an access by the worker on the day of an exit.
grant select (id, org_id, user_id, name, email, job_title, bond, cost_center_id, admitted_on, left_on, left_kind,
              left_by, access_ended_at, created_by, created_at, updated_at)
  on work.team_people to authenticated;
grant select on work.payroll_months, work.payroll_lines to authenticated;
grant execute on function
  api.team_people(),
  api.team_frame(),
  api.team_cost_centers(),
  api.team_admission_read(uuid),
  api.team_admit(jsonb),
  api.team_person_save(uuid, jsonb),
  api.team_exit(uuid, date, text),
  api.payroll_month(date),
  api.payroll_lines(date),
  api.payroll_missing(date),
  api.payroll_people(),
  api.payroll_months(),
  api.payroll_read(date, uuid),
  api.payroll_line_save(uuid, jsonb),
  api.payroll_close(date, date, date, jsonb, text)
  to authenticated;
-- The helper the policies of the team's files and readings call, as whoever reads.
grant execute on function private.team_manages() to authenticated, app_server, app_worker;
grant execute on function worker.end_access(uuid), worker.reconcile_end_access() to app_worker;

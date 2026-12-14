-- The Agenda of each person (TR-040 to TR-046): read and set through api by the firm's people; the calendar link and
-- the e-mail's stop link answered by the server's own role with the token of the address; the e-mail of the morning
-- reserved and written by the worker.
grant execute on function api.agenda_range(date, date), api.agenda_me(), api.agenda_hearings(text, int),
  api.agenda_lawsuits(text), api.agenda_morning_email(boolean), api.agenda_link_start(), api.agenda_link_end()
  to authenticated;
grant execute on function api.agenda_feed(text), api.morning_email_link(text), api.morning_email_stop(text)
  to app_server;
grant execute on function worker.morning_email_owed(date, int), worker.morning_email_reserve(uuid, uuid, date, int),
  worker.morning_email_skip(date), worker.morning_email_read(bigint) to app_worker;

-- 0118 · a agenda de cada pessoa · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Agenda of each person (docs/PLANO.md F7; parity TR-040 to TR-046):

--   core.person_settings  gains whether the person's e-mail of the morning goes (TR-044), on until they stop it, on
--                         the Agenda or in one click from the e-mail itself.

-- The rest of the Agenda keeps no table of its own: the calendars read the courts' and the attendance's rows; the
-- e-mail of the morning is reserved once per person and day in ops.outbound_notices (kind work.morning_email, the
-- person as subject and recipient, the day of Brasília as the occurrence); the calendar link of a person and the
-- one-click stop of the e-mail are rows of core.access_links (purposes agenda_ics and morning_email_stop), kept as
-- the token's hash only.
alter table core.person_settings add column morning_email boolean not null default true;

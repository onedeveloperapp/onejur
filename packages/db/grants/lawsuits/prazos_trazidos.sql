-- The open deadlines of the previous system (TB-044): what a line comes to read, the spreadsheet brought and a deadline
-- brought confirmed on the previous system's day, by a person of the firm through api; the lines left out are counted
-- in the part of /casos/importar that reads them.
grant execute on function api.deadline_import_view(), api.deadline_import_context(text[]),
  api.deadline_import_bring(text, text, text, jsonb), api.deadline_keep_previous(uuid) to authenticated;

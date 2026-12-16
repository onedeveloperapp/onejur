-- The Segments (docs/PLANO.md F12; MK-029 to MK-031): the page and the count of a segment being made, read through api
-- by the firm's people; a segment made, changed, archived or brought back, exported, and the marketing term accepted
-- for the firm, through api. No table is read directly.
grant execute on function
  api.segments(),
  api.segment_count(jsonb),
  api.segment_save(uuid, text, jsonb),
  api.segment_archive(uuid, text),
  api.segment_export(uuid, text[]),
  api.marketing_term_accept(uuid)
  to authenticated;

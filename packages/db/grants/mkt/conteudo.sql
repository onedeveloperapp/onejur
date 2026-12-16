-- The Conteúdo (docs/PLANO.md F12; MK-039 to MK-049): the board and the Hoje's week, read through api by the firm's
-- people; the settings given or set aside by who decides for the firm, and a piece taken out, taken to the lawyer now,
-- changed, approved or published, through api; what OneJur reads of an area, the firm's weeks, the pautas and the nets,
-- in the worker. No table is read directly.
grant execute on function
  api.content_board(uuid),
  api.content_week(),
  api.content_settings_save(jsonb),
  api.content_decline(),
  api.content_piece_drop(uuid),
  api.content_piece_validate_now(uuid),
  api.content_piece_change(uuid, text),
  api.content_piece_approve(uuid, text),
  api.content_piece_publish(uuid, text)
  to authenticated;
grant execute on function
  worker.content_readings_open(uuid),
  worker.content_plan_target(uuid),
  worker.content_planned(uuid, jsonb, text),
  worker.topics_target(uuid),
  worker.topics_read(uuid, jsonb, text),
  worker.content_write_target(uuid),
  worker.content_written(uuid, timestamptz, jsonb),
  worker.content_advance(uuid),
  worker.reconcile_content_plan(),
  worker.reconcile_topics_read(),
  worker.reconcile_content_write(),
  worker.reconcile_content_rewrite(),
  worker.reconcile_art_ask()
  to app_worker;

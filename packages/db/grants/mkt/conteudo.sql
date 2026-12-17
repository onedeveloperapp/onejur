-- The Conteúdo and its Artes (docs/PLANO.md F12; MK-039 to MK-054): the board and the Hoje's week, read through api by
-- the firm's people; the settings given or set aside by who decides for the firm, the theme of the arts chosen by who
-- manages the firm's account, and a piece asked for, taken out, its art asked now, changed, approved or published,
-- through api; what OneJur reads of an area, the firm's weeks, the pautas, the arts it draws and the nets, in the
-- worker. No table is read directly.
grant execute on function
  api.content_board(uuid),
  api.content_week(),
  api.content_settings_save(jsonb),
  api.content_decline(),
  api.content_piece_drop(uuid),
  api.content_art_ask(uuid),
  api.content_art_theme_save(text, uuid),
  api.content_piece_request(text, text, text, text, uuid, date),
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
  worker.art_draw_target(uuid),
  worker.art_file_reserve(uuid, text, text, bigint),
  worker.art_drawn(uuid, jsonb, uuid[]),
  worker.art_timeout(uuid),
  worker.reconcile_art_draw(),
  worker.reconcile_art_timeout(),
  worker.reconcile_content_plan(),
  worker.reconcile_topics_read(),
  worker.reconcile_content_write(),
  worker.reconcile_content_rewrite(),
  worker.reconcile_art_ask()
  to app_worker;

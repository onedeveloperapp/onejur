-- The Radar geral (parity MK-067, MK-068): anybody of a firm reads the states' numbers through api; the worker reads the
-- sources and keeps them.
grant execute on function api.radar_states() to authenticated;
grant execute on function worker.radar_bar_saved(jsonb), worker.radar_population_saved(int, jsonb),
  worker.radar_source_unread(text, text), worker.reconcile_radar_read()
to app_worker;

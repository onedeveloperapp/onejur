-- The firm's site (docs/PLANO.md F12; MK-055 to MK-066): its board, its facts for the preview and each lawyer's card,
-- read through api by the firm's people; the build, a page's head, an area's page hidden, a rewrite, the publication,
-- the take-down, the articles, the subjects set aside, the domain and a reading asked, through api; the names the edge
-- may answer for, read by the server alone; the map, the pages, the articles, the builds, the disk, the readings, the
-- domain, the week and the nets, in the worker. No table is read directly.
grant execute on function
  api.site_board(),
  api.site_facts(),
  api.site_member(),
  api.site_start(text, text, text),
  api.site_page_head_save(uuid, text, text),
  api.site_page_hidden(uuid, boolean),
  api.site_page_rewrite(uuid, text, text),
  api.site_publish(),
  api.site_take_down(),
  api.site_member_save(boolean, text, boolean, uuid[], text),
  api.site_article_ask(uuid, text, uuid),
  api.site_topic_dismiss(uuid, text),
  api.site_article_decide(uuid, boolean, text, text),
  api.site_article_withdraw(uuid),
  api.site_article_author(uuid, uuid),
  api.site_domain_set(text),
  api.site_domain_remove(),
  api.site_diagnosis_ask(text)
  to authenticated;
grant execute on function api.site_host_allowed(text) to app_server;
grant execute on function
  worker.site_map_target(uuid),
  worker.site_map_saved(uuid, jsonb, text),
  worker.site_page_target(uuid),
  worker.site_page_written(uuid, timestamptz, timestamptz, jsonb, uuid),
  worker.site_article_target(uuid),
  worker.site_article_written(uuid, timestamptz, jsonb, uuid),
  worker.site_build_target(uuid),
  worker.site_build_file_reserve(uuid, int, bigint),
  worker.site_built(uuid, int, uuid, text, jsonb, bigint, timestamptz),
  worker.site_sync_list(),
  worker.site_synced(jsonb),
  worker.site_diagnose_target(uuid),
  worker.site_diagnosed(uuid, jsonb, text),
  worker.site_domain_target(uuid),
  worker.site_domain_checked(uuid, jsonb),
  worker.site_weekly(uuid),
  worker.reconcile_site_map(),
  worker.reconcile_site_page_write(),
  worker.reconcile_site_article_write(),
  worker.reconcile_site_build(),
  worker.reconcile_site_sync(),
  worker.reconcile_site_diagnose(),
  worker.reconcile_site_domain(),
  worker.reconcile_site_weekly()
  to app_worker;

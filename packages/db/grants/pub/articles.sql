-- The help and the blog as the operator's articles (parity SP-007, SP-008, SP-028, SP-029; D13): the server reads what
-- is published, at the site's build and when the operator's command moves the tag site:artigos; the operator writes,
-- publishes, orders and deletes them. No role reads pub.articles nor pub.article_groups directly. The usage of the
-- schemas is in site.sql.
grant execute on function api.site_articles(text), api.site_article_groups(), api.site_article(text, text),
  api.site_article_map()
to app_server;
grant execute on function admin.articles(), admin.article(uuid),
  admin.article_save(uuid, text, text, text, text, text, uuid, text, text[]), admin.article_publish(uuid, boolean),
  admin.article_delete(uuid), admin.article_move(uuid, int), admin.article_group_save(uuid, text, text),
  admin.article_group_delete(uuid), admin.article_group_move(uuid, int)
to operator;

-- The scripts of the firm's own areas (parity ID-036): every person of a firm reads them at aal2; who manages the firm
-- account asks OneJur to write one again (with up to three papers of the area), corrects a draft, publishes it, withdraws the one in force and copies it to
-- correct. The job reads its target, records what came of it and is enqueued again by its net.
grant execute on function api.area_scripts_view() to authenticated;
grant execute on function api.ask_area_script(uuid, text) to authenticated;
grant execute on function api.save_area_script(uuid, jsonb) to authenticated;
grant execute on function api.publish_area_script(uuid) to authenticated;
grant execute on function api.withdraw_area_script(uuid, text) to authenticated;
grant execute on function api.copy_area_script(uuid) to authenticated;
grant execute on function api.add_area_script_papers(uuid, uuid[]) to authenticated;
grant execute on function
  worker.area_script_target(uuid),
  worker.area_script_done(uuid, uuid, boolean, text, jsonb),
  worker.reconcile_area_scripts()
to app_worker;

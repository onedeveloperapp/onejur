-- The Remarketing (docs/PLANO.md F12; MK-014 to MK-020): the page of an area, read through api by the firm's people; a
-- stage's rule saved by who decides for the firm, and a card's remarketing stopped, started again or its loss undone,
-- through api; what the rule reads of a card, what it stores, the message it sends, the loss and the nets, in the
-- worker. No table is read directly.
grant execute on function
  api.remarketing(uuid, date),
  api.remarketing_rule_save(uuid, boolean, int[], int, text),
  api.remarketing_stop(uuid),
  api.remarketing_restart(uuid),
  api.remarketing_undo(uuid)
  to authenticated;
grant execute on function
  worker.followup_hold(uuid),
  worker.followup_facts(uuid),
  worker.followup_store(uuid, jsonb, text, timestamptz),
  worker.followup_write_target(uuid),
  worker.followup_send(uuid, int, int, timestamptz, text, text, text),
  worker.followup_lose(uuid, text, int),
  worker.reconcile_followup_send(),
  worker.reconcile_followup_settle()
  to app_worker;

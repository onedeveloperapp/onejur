-- The Funil (docs/PLANO.md F12; MK-001 to MK-013): the board, the month's funnel, a card's panel and the contact's card,
-- read through api by the firm's people; the commands on cards and on an area's stages, through api; the follow of a
-- conversation and the reading of the firm's own stages, in the worker. No table is read directly.
grant execute on function
  api.funnel_board(uuid, date),
  api.funnel_reach(uuid, date),
  api.funnel_card(uuid),
  api.conversation_funnel(uuid),
  api.funnel_card_move(uuid, uuid),
  api.funnel_card_lose(uuid, text, uuid),
  api.funnel_card_undo(uuid),
  api.funnel_suggestion_answer(uuid, boolean),
  api.funnel_card_value(uuid, bigint),
  api.funnel_stages_save(uuid, jsonb, jsonb, jsonb)
  to authenticated;
grant execute on function
  worker.funnel_facts(uuid),
  worker.funnel_apply(uuid, jsonb, text, timestamptz),
  worker.reconcile_funnel_follow(),
  worker.funnel_read_target(uuid),
  worker.funnel_reading(uuid, uuid, text, timestamptz),
  worker.reconcile_funnel_read()
  to app_worker;

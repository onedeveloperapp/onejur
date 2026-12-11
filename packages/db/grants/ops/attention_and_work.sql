-- Read under their policies (the firm's own rows); written only through private.attention_*, private.record_work and
-- private.undo_work, which commands of every role call.
grant select on ops.attention, ops.work_ledger, ops.work_months to authenticated;
grant select on ref.attention_kinds, ref.work_kinds to authenticated, operator, app_server, app_worker;
grant execute on function
  private.attention_open(text, uuid, text, text, uuid, uuid, timestamptz, timestamptz, timestamptz, jsonb,
                         core.firm_function[]),
  private.attention_close(text, uuid, text, text),
  private.record_work(text, uuid, uuid, text, text, boolean, text),
  private.undo_work(bigint)
to authenticated, operator, app_server, app_worker;
grant execute on function private.firm_function() to authenticated;
grant execute on function api.my_attention() to authenticated;

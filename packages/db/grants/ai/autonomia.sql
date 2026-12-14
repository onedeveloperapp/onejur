-- What OneJur decides alone and the answers that wait for a person (parity IA-014 to IA-021): a person of a firm reads
-- the firm's choices and changes them, or decides an answer, only through these commands, which check who they are;
-- the operator holds a decision or sets a task's ceiling at aal2. The tables are read by no role directly.
grant execute on function
  api.firm_autonomy(),
  api.set_autonomy(text, text, int),
  api.decide_approval(uuid, text, jsonb, text),
  api.approvals_page(int)
to authenticated;
grant execute on function
  admin.autonomy_hold(text, boolean, text),
  admin.ai_task_ceiling(text, text, int, text)
to operator;

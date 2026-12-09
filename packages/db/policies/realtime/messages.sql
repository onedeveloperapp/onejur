-- The private channel of a firm (docs/PLANO.md 4.4; E8): a person receives the marks of their own firm's channel,
-- firm:<org_id>, and no other. The same helper as every policy, so the browser's socket sees the firm of who opened it.
drop policy if exists firm_channel on realtime.messages;
create policy firm_channel on realtime.messages for select to authenticated
  using (realtime.topic() = 'firm:' || (select private.firm())::text);

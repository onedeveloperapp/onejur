-- Ends a lawyer's custody at once (parity ID-059, ID-060): its seal and any court's code waiting for a batch are
-- discarded, so nothing can open them again, and the connection shows as ended with why (last_error, when the system
-- or the firm ended it, never the lawyer). The lawyer is told on the bell when somebody else or the system ended it
-- while they are still in the firm.
-- `p_by` is the person who ended it, or null for the system. Called with the row unlocked or locked; answers ended,
-- or unchanged when it had ended already.
create or replace function private.custody_end(p_connection uuid, p_reason text, p_by uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  select * into c from core.connections x where x.id = p_connection for update;
  if c.id is null or c.custody is null or c.status = 'disconnected' then
    return 'unchanged';
  end if;
  delete from custody.secrets s where s.connection_id = c.id;
  delete from custody.batch_codes b where b.connection_id = c.id;
  update core.connections x
  set status = 'disconnected', disconnected_by = p_by, disconnected_at = now(),
      last_error = case when p_reason = 'by_owner' then null else p_reason end
  where x.id = c.id;
  perform private.record_audit('custody.ended', c.org_id, 'connection', c.id::text,
    jsonb_build_object('custody', c.custody, 'provider', c.provider, 'reason', p_reason));
  if p_by is distinct from c.owner_id
     and exists (select 1 from core.memberships m where m.user_id = c.owner_id and m.org_id = c.org_id) then
    perform private.notify(c.owner_id, c.org_id, 'conta', 'identidade.custody_ended',
      'custody_ended:' || c.id::text || ':' || extract(epoch from now())::bigint::text,
      jsonb_build_object('custody', c.custody, 'reason', p_reason), '/settings/conexoes');
  end if;
  return 'ended';
end
$$;

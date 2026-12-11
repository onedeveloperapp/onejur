-- An answer that waited and no longer has anything to decide (its subject changed, was removed, or a newer answer
-- came) leaves the queue with why (parity IA-014): its line of attention closes, and its answer follows the run's
-- guard from now. Returns whether it was waiting.
create or replace function private.approval_withdraw(p_approval uuid, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a ai.approvals;
  v_days int := coalesce((private.knobs() ->> 'ai_output_days')::int, 30);
begin
  update ai.approvals
  set status = 'withdrawn', decided_at = now(), decision_note = left(btrim(coalesce(p_reason, 'Retirada.')), 2000)
  where id = p_approval and status = 'pending'
  returning * into a;
  if a.id is null then
    return false;
  end if;
  update ai.runs set output_until = now() + make_interval(days => v_days) where id = a.run_id and output is not null;
  perform private.attention_close('ai.approval_waiting', a.org_id, 'approval', a.id::text);
  return true;
end
$$;

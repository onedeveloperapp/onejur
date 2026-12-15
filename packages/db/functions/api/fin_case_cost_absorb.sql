-- Who enters in the books absorbs a case's cost the client owed back (FI-049): the firm keeps it as its own, with the
-- reason; its reimbursement bill not paid yet is cancelled, never deleted. With the second factor.
create or replace function api.fin_case_cost_absorb(p_cost uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
  k fin.case_costs;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  update fin.case_costs set absorbed_at = now(), absorbed_by = auth.uid(), absorbed_reason = v_reason
  where id = p_cost and org_id = firm and absorbed_at is null
  returning * into k;
  if not found then
    raise exception 'cost_not_found' using errcode = 'P0002';
  end if;
  update fin.bills set status = 'cancelled', closed_at = now(), closed_by = auth.uid(), closed_reason = v_reason,
    remind_next_at = null, updated_at = now()
  where id = k.bill_id and status = 'open' and paid_cents = 0;
  if k.bill_id is not null then
    perform private.finance_bill_attention(k.bill_id);
  end if;
  perform private.record_audit('fin.case_cost_absorbed', firm, 'case', k.case_id::text, jsonb_build_object('cost', k.id));
  perform private.record_event('case', k.case_id::text, firm, 'case.cost_absorbed', jsonb_build_object('cost', k.id));
end
$$;

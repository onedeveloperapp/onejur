-- What came of a reading of a firm's fee terms (parity FI-042), while it waits: read (the values the rule checked
-- against the contract's words, in the columns of fin.fee_terms), not a fee contract, or failed with its code. A
-- contract written again while OneJur read it is read again, as it is now. The database checks only the shape of what
-- the rule kept: the known fields, each a number within the bounds fin.fee_terms holds. Returns what came of it.
create or replace function worker.fee_terms_read_done(
  p_org uuid,
  p_run uuid,
  p_hash text,
  p_status text,
  p_code text,
  p_fees jsonb,
  p_read text[],
  p_dropped text[],
  p_note text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  known constant text[] := array['entry_cents', 'installments', 'installment_cents', 'monthly_cents', 'monthly_months',
    'success_percent', 'success_min_cents', 'settlement_percent', 'hearing_cents', 'appeal_cents',
    'late_fine_percent', 'late_interest_percent'];
  v_model jsonb;
  v_fees jsonb := coalesce(p_fees, '{}'::jsonb);
  v_status text := coalesce(p_status, 'failed');
begin
  perform 1 from fin.fee_terms_readings x where x.org_id = p_org and x.status = 'waiting' for update;
  if not found then
    return 'not_waiting';
  end if;
  v_model := private.firm_contract_model(p_org);
  if v_model is not null and v_model ->> 'hash' is distinct from p_hash then
    perform private.enqueue('fin.fee_terms_read', p_org::text, p_org);
    return 'again';
  end if;
  if v_status not in ('read', 'not_contract', 'failed') then
    raise exception 'status_invalid' using errcode = '22023';
  end if;
  if v_status <> 'read' then
    v_fees := '{}'::jsonb;
  end if;
  if jsonb_typeof(v_fees) <> 'object'
     or exists (select 1 from jsonb_each(v_fees) e
                where e.key <> all (known) or jsonb_typeof(e.value) <> 'number' or (e.value #>> '{}')::numeric < 0
                   or (e.key like '%percent' and (e.value #>> '{}')::numeric > 100)
                   or (e.key = 'installments' and (e.value #>> '{}')::numeric > 60)
                   or (e.key = 'monthly_months' and (e.value #>> '{}')::numeric > 120))
     or not coalesce(p_read, '{}') <@ known or not coalesce(p_dropped, '{}') <@ known then
    raise exception 'fees_invalid' using errcode = '22023';
  end if;
  update fin.fee_terms_readings
  set status = v_status,
      code = case when v_status = 'failed' then coalesce(nullif(p_code, ''), 'failed') end,
      fees = v_fees,
      read_fields = case when v_status = 'read' then coalesce(p_read, '{}') else '{}' end,
      dropped_fields = case when v_status = 'read' then coalesce(p_dropped, '{}') else '{}' end,
      note = left(nullif(btrim(coalesce(p_note, '')), ''), 400),
      run_id = case when exists (select 1 from ai.runs a where a.id = p_run and a.org_id = p_org) then p_run end,
      finished_at = now()
  where org_id = p_org;
  if v_status <> 'failed' then
    perform private.record_audit('fin.fee_terms_read', p_org, 'model', v_model ->> 'id',
      jsonb_build_object('status', v_status, 'read', coalesce(cardinality(p_read), 0)));
  end if;
  return v_status;
end
$$;

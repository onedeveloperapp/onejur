-- Whether OneJur reads the fee terms of a firm's contract now (parity FI-042), and if so the reading waits and its job
-- is in the queue: for a firm that keeps its books in OneJur, whose default contract (private.firm_contract_model)
-- OneJur has not read as it is now, within fee_terms_readings_per_day readings a day of Brasília. A contract already
-- read, or whose reading failed, as it is now, is not read again by itself: who decides asks again
-- (api.fee_terms_read_ask). Called where a contract model changes (docs.models' trigger) and by the hourly net.
create or replace function private.fee_terms_read_due(p_org uuid, p_by uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_model jsonb := private.firm_contract_model(p_org);
  v_per_day int := coalesce((select (s.value #>> '{}')::int from ref.settings s
                             where s.key = 'fee_terms_readings_per_day'), 20);
begin
  if v_model is null
     or not coalesce((select o.keeps_finance from core.firm_operation o where o.org_id = p_org), false)
     or exists (select 1 from fin.fee_terms_readings r
                where r.org_id = p_org and r.model_id = (v_model ->> 'id')::uuid
                  and r.model_hash = v_model ->> 'hash')
     or private.fee_terms_reads_today(p_org) >= v_per_day then
    return false;
  end if;
  insert into fin.fee_terms_readings as r (org_id, model_id, model_name, model_hash, asked_by)
  values (p_org, (v_model ->> 'id')::uuid, left(v_model ->> 'name', 120), v_model ->> 'hash', p_by)
  on conflict (org_id) do update set
    model_id = excluded.model_id, model_name = excluded.model_name, model_hash = excluded.model_hash,
    asked_by = excluded.asked_by, asked_at = now(), status = 'waiting', code = null, finished_at = null;
  perform private.enqueue('fin.fee_terms_read', p_org::text, p_org);
  return true;
end
$$;

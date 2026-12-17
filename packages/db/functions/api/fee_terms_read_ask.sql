-- Who decides for the firm asks OneJur to read the fee terms of the firm's contract again (parity FI-042): after a
-- reading that failed, or to read the contract as it is now. Needs the firm's default contract; within
-- fee_terms_readings_per_day readings a day of Brasília; never in a support visit; with the second factor. Runs on
-- the interactive lane (fin.fee_terms_read), never in the request. On the record.
create or replace function api.fee_terms_read_ask() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_model jsonb;
  v_per_day int := coalesce((select (s.value #>> '{}')::int from ref.settings s
                             where s.key = 'fee_terms_readings_per_day'), 20);
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_model := private.firm_contract_model(v_firm);
  if v_model is null then
    raise exception 'no_contract' using errcode = '22023';
  end if;
  if private.fee_terms_reads_today(v_firm) >= v_per_day then
    raise exception 'day_limit' using errcode = '22023';
  end if;
  insert into fin.fee_terms_readings as r (org_id, model_id, model_name, model_hash, asked_by)
  values (v_firm, (v_model ->> 'id')::uuid, left(v_model ->> 'name', 120), v_model ->> 'hash', auth.uid())
  on conflict (org_id) do update set
    model_id = excluded.model_id, model_name = excluded.model_name, model_hash = excluded.model_hash,
    asked_by = excluded.asked_by, asked_at = now(), status = 'waiting', code = null, finished_at = null;
  perform private.enqueue('fin.fee_terms_read', v_firm::text, v_firm);
  perform private.record_audit('fin.fee_terms_read_asked', v_firm, 'model', v_model ->> 'id', '{}'::jsonb);
  return 'asked';
end
$$;

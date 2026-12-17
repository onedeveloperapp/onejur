-- What the reading of a firm's fee terms reads (parity FI-042), while it waits: the firm's default contract as it is
-- now, its name, text and hash, and who asked. A firm whose contract left has its reading failed as no_contract, and
-- nothing is read.
create or replace function worker.fee_terms_read_target(p_org uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r fin.fee_terms_readings;
  v_model jsonb;
begin
  select * into r from fin.fee_terms_readings x where x.org_id = p_org and x.status = 'waiting' for update;
  if not found then
    return null;
  end if;
  v_model := private.firm_contract_model(p_org);
  if v_model is null then
    update fin.fee_terms_readings set status = 'failed', code = 'no_contract', finished_at = now()
    where org_id = p_org;
    return null;
  end if;
  update fin.fee_terms_readings
  set model_id = (v_model ->> 'id')::uuid, model_name = left(v_model ->> 'name', 120), model_hash = v_model ->> 'hash'
  where org_id = p_org;
  return jsonb_build_object('org_id', p_org, 'model_id', v_model ->> 'id', 'name', v_model ->> 'name',
    'body', v_model ->> 'body', 'hash', v_model ->> 'hash', 'asked_by', r.asked_by);
end
$$;

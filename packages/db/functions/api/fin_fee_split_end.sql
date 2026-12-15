-- A case's split of fees with a colleague ends with its reason (FI-048): what was already written of it stays. Who
-- reads the books and is a sócio, a lawyer or the controladoria; with the second factor.
create or replace function api.fin_fee_split_end(p_split uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view', false);
  s fin.fee_splits;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  update fin.fee_splits set ended_at = now(), ended_by = auth.uid(), ended_reason = v_reason
  where id = p_split and org_id = firm and ended_at is null
  returning * into s;
  if not found then
    raise exception 'split_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('fin.fee_split_ended', firm, 'case', s.case_id::text, jsonb_build_object('split', s.id));
  perform private.record_event('case', s.case_id::text, firm, 'case.fee_split_ended', jsonb_build_object('split', s.id));
end
$$;

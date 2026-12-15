-- Who enters in the books stops a series OneJur made, with the reason (FI-030): its bills still open are cancelled
-- with that reason, and that counterparty is never made a series again (its key stays, stopped). On the record.
create or replace function api.fin_series_stop(p_series uuid, p_reason text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  s fin.series;
  v_bill uuid;
  v_cancelled int := 0;
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  select * into s from fin.series x where x.id = p_series and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.status = 'stopped' then
    return 0;
  end if;
  update fin.series set status = 'stopped', stopped_at = now(), stopped_by = auth.uid(), stopped_reason = v_reason
  where id = s.id;
  for v_bill in
    update fin.bills
    set status = 'cancelled', closed_at = now(), closed_by = auth.uid(), closed_reason = v_reason, updated_at = now()
    where series_id = s.id and org_id = firm and status = 'open'
    returning id
  loop
    v_cancelled := v_cancelled + 1;
    perform private.finance_bill_recompute(v_bill);
  end loop;
  perform private.record_audit('fin.series_stopped', firm, 'fin_series', s.id::text,
    jsonb_build_object('cancelled', v_cancelled));
  return v_cancelled;
end
$$;

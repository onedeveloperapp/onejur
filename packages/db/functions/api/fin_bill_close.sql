-- A bill closed with the reason, 3 to 300 letters, nothing deleted (FI-028): cancelled by who enters in the books, or
-- a bill to receive written off, the client not going to pay it, only by who configures them. Its payments stay; what
-- waits of it and the client's state are written again. On the record.
create or replace function api.fin_bill_close(p_bill uuid, p_how text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard(case when p_how = 'write_off' then 'configure' else 'operate' end);
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  b fin.bills;
begin
  if coalesce(p_how, '') not in ('cancel', 'write_off') then
    raise exception 'how' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  select * into b from fin.bills x where x.id = p_bill and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.status <> 'open' then
    raise exception 'bill_not_open' using errcode = '22023';
  end if;
  if p_how = 'write_off' and b.direction <> 'receive' then
    raise exception 'not_receivable' using errcode = '22023';
  end if;
  update fin.bills
  set status = case when p_how = 'cancel' then 'cancelled' else 'written_off' end, closed_at = now(),
      closed_by = auth.uid(), closed_reason = v_reason, updated_at = now()
  where id = b.id;
  perform private.finance_bill_recompute(b.id);
  perform private.record_audit(case when p_how = 'cancel' then 'fin.bill_cancelled' else 'fin.bill_written_off' end,
    firm, 'fin_bill', b.id::text, jsonb_build_object('direction', b.direction, 'paid', b.paid_cents > 0));
end
$$;

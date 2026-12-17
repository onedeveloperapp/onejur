-- What waits of a client's paper (FI-033, FI-063, FI-078): one held for a person ("Emitir", the firm keeping the
-- decision client_receipt) or failed after its tries waits for who enters in the books, as fin.recibo_espera or
-- fin.prestacao_espera; anything else waits for nobody. The same as the hourly check's predicates.
create or replace function private.finance_paper_attention(p_paper uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x fin.client_papers;
  v_kind text;
begin
  select * into x from fin.client_papers where id = p_paper;
  if not found then
    return;
  end if;
  v_kind := case x.kind when 'recibo' then 'fin.recibo_espera' else 'fin.prestacao_espera' end;
  if x.status = 'failed' or (x.status = 'owed' and x.requested_at is null) then
    perform private.attention_open(v_kind, x.org_id, 'client_paper', x.id::text, x.case_id,
      p_detail => jsonb_strip_nulls(jsonb_build_object(
        'why', case when x.status = 'failed' then 'failed' else 'held' end, 'cents', x.cents,
        'bill', (select p.bill_id from fin.bill_payments p where p.id = x.payment_id))));
  else
    perform private.attention_close(v_kind, x.org_id, 'client_paper', x.id::text);
  end if;
end
$$;

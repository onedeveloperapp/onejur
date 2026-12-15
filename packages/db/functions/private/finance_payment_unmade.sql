-- What undoing a bill's payment undoes besides the bill (FI-033, FI-048), in the same transaction: its receipt is
-- voided and the document it issued withdrawn (/verificar says so), and each colleague's share it owed that nobody
-- paid yet is cancelled; a share already paid stays, for a person to settle with the colleague.
create or replace function private.finance_payment_unmade(p_payment uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p fin.bill_payments;
  v_paper uuid;
  v_bill uuid;
  v_bills uuid[];
begin
  select * into p from fin.bill_payments where id = p_payment;
  if not found then
    return;
  end if;
  for v_paper in select x.id from fin.client_papers x where x.payment_id = p.id and x.status <> 'void' loop
    perform private.finance_paper_void(v_paper, 'O pagamento deste recibo foi desfeito.');
  end loop;
  with gone as (
    update fin.bills
    set status = 'cancelled', closed_at = now(), closed_by = auth.uid(),
        closed_reason = 'O recebimento dos honorários foi desfeito.', remind_next_at = null, updated_at = now()
    where org_id = p.org_id and origin_key like 'split:' || p.id::text || ':%' and status = 'open' and paid_cents = 0
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_bills from gone;
  foreach v_bill in array v_bills loop
    perform private.finance_bill_attention(v_bill);
  end loop;
end
$$;

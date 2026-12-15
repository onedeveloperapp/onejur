-- What a bill's payment owes besides the bill (FI-033, FI-048), in the payment's transaction, by a person or by OneJur:
--   the client's receipt: a payment of a bill to receive of a case owes one (fin.client_papers, kind recibo, one per
--     payment), of whom the bill names, else of the case's first adult claimant, else of who answers for a minor one;
--     what it was for is the bill's own words, or a code the receipt's text says (@<source>[:<what>]); issued by
--     OneJur where the firm lets it (client_receipt), or waiting for "Emitir";
--   a colleague's share of a case's fees: a payment of a bill of the case's fees (its contract, an act, a success)
--     owes each split in force (fin.fee_splits) its percent of what the payment settled, a bill to pay OneJur writes
--     in "Honorários de advogados parceiros", once per payment and split (split:<payment>:<split>).
create or replace function private.finance_payment_made(p_payment uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p fin.bill_payments;
  b fin.bills;
  v_person uuid;
  v_payer text;
  v_paper uuid;
  v_category uuid;
  sp fin.fee_splits;
  v_bill uuid;
  v_today date := private.brasilia_today();
begin
  select * into p from fin.bill_payments where id = p_payment and undone_at is null;
  if not found then
    return;
  end if;
  select * into b from fin.bills where id = p.bill_id;
  if b.direction <> 'receive' or b.case_id is null then
    return;
  end if;

  if b.person_id is not null then
    select x.id, x.full_name into v_person, v_payer from core.people x where x.id = b.person_id;
  else
    select c.person_id, c.name into v_person, v_payer from private.finance_case_client(b.case_id) c;
  end if;
  v_payer := coalesce(nullif(btrim(v_payer), ''), nullif(btrim(b.counterparty), ''));
  if v_payer is not null then
    insert into fin.client_papers (org_id, kind, case_id, person_id, payment_id, payer, cents, paid_on, about)
    values (b.org_id, 'recibo', b.case_id, v_person, p.id, left(v_payer, 200), p.base_cents + p.extra_cents, p.paid_on,
            coalesce(nullif(btrim(b.description), ''),
                     '@' || b.source || case
                       when b.source = 'fees' then coalesce(':' || nullif(split_part(b.origin_key, ':', 3), ''), '')
                       when b.source = 'act' then coalesce(':' || nullif(split_part(b.origin_key, ':', 1), ''), '')
                       else '' end))
    on conflict (payment_id) where kind = 'recibo' do nothing
    returning id into v_paper;
    if v_paper is not null then
      perform private.finance_paper_owe(v_paper);
    end if;
  end if;

  if b.source in ('fees', 'success', 'act') then
    v_category := private.finance_category(b.org_id, 'despesa.parceiros');
    if v_category is null then
      return;
    end if;
    for sp in select * from fin.fee_splits s where s.case_id = b.case_id and s.ended_at is null order by s.created_at loop
      v_bill := null;
      insert into fin.bills (org_id, direction, counterparty, category_id, cost_center_id, case_id, cents, due_on,
                             competence_on, origin_key, source, by_one)
      values (b.org_id, 'pay', sp.name, v_category, b.cost_center_id, b.case_id,
              greatest(round(p.base_cents * sp.percent / 100)::bigint, 1), v_today + 5, v_today,
              'split:' || p.id::text || ':' || sp.id::text, 'split', true)
      on conflict (org_id, origin_key) where origin_key is not null do nothing
      returning id into v_bill;
      if v_bill is not null then
        perform private.finance_bill_attention(v_bill);
      end if;
    end loop;
  end if;
end
$$;

-- Who enters in the books registers a bill paid or received by hand (FI-026, FI-027): the account and the day of the
-- cash, what came in or went out, and how it pays the bill: the whole rest (what came above it is fine and interest,
-- said apart now or later, or split by the case's fee contract, p_fields.split_by contract, the rule run by the
-- command), a part (the bill stays open for the rest), or a part with the rest let go as a discount (the bill is
-- paid). The entry is written through the books' own path (api.fin_entry_save: the account, the closed month, the
-- category of its kind), of the bill's category or the one said now for a bill that had none, and tied to the bill by
-- the one writer of a payment (private.finance_bill_pay, which does what the payment owes: the client's receipt, a
-- colleague's share). On the record. Answers the payment and the entry.
create or replace function api.fin_bill_pay(p_bill uuid, p_fields jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  b fin.bills;
  c fin.categories;
  v_way text := coalesce(p_fields ->> 'way', '');
  v_paid bigint;
  v_rest bigint;
  v_base bigint;
  v_extra bigint := 0;
  v_discount bigint := 0;
  v_category uuid;
  v_kind text;
  v_sign text;
  v_entry jsonb;
  v_payment uuid;
  v_fine bigint;
  v_interest bigint;
  v_by text := nullif(p_fields ->> 'split_by', '');
begin
  select * into b from fin.bills x where x.id = p_bill and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.status <> 'open' then
    raise exception 'bill_not_open' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'cents', '') !~ '^[0-9]{1,13}$' or (p_fields ->> 'cents')::bigint = 0 then
    raise exception 'cents' using errcode = '22023';
  end if;
  v_paid := (p_fields ->> 'cents')::bigint;
  v_rest := b.cents - b.paid_cents;
  if v_way = 'whole' and v_paid >= v_rest then
    v_base := v_rest;
    v_extra := v_paid - v_rest;
  elsif v_way = 'part' and v_paid < v_rest then
    v_base := v_paid;
  elsif v_way = 'discount' and v_paid < v_rest then
    v_base := v_paid;
    v_discount := v_rest - v_paid;
  else
    raise exception 'cents' using errcode = '22023';
  end if;
  begin
    v_category := coalesce(b.category_id, nullif(p_fields ->> 'category_id', '')::uuid);
    v_fine := nullif(p_fields ->> 'fine_cents', '')::bigint;
    v_interest := nullif(p_fields ->> 'interest_cents', '')::bigint;
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  select * into c from fin.categories x where x.id = v_category and x.org_id = firm and x.archived_at is null
    and x.kind = any (case when b.direction = 'pay' then array['expense', 'partner_out']
                           else array['income', 'partner_in'] end);
  if not found then
    raise exception 'category' using errcode = '22023';
  end if;
  if (v_fine is null) <> (v_interest is null) or (v_fine is not null and v_extra = 0)
     or (v_fine is not null and coalesce(v_by, 'person') not in ('person', 'contract')) then
    raise exception 'split' using errcode = '22023';
  end if;
  v_kind := case c.kind when 'expense' then 'expense' when 'income' then 'income' else 'partner' end;
  v_sign := case when c.kind in ('partner_in', 'partner_out') then case when b.direction = 'pay' then 'out' else 'in' end end;
  v_entry := api.fin_entry_save(jsonb_build_object(
    'kind', v_kind, 'way', v_sign, 'account_id', p_fields ->> 'account_id', 'cents', v_paid::text,
    'occurred_on', p_fields ->> 'paid_on', 'competence_on', b.competence_on, 'category_id', c.id,
    'cost_center_id', b.cost_center_id, 'case_id', b.case_id, 'counterparty', b.counterparty,
    'description', b.description));
  if b.category_id is null then
    update fin.bills set category_id = c.id, updated_at = now() where id = b.id;
  end if;
  v_payment := private.finance_bill_pay(b.id, (v_entry ->> 'id')::uuid, (p_fields ->> 'paid_on')::date, v_base,
                                        v_extra, v_discount, false);
  if v_fine is not null then
    perform private.finance_payment_split_write(v_payment, v_fine, v_interest, coalesce(v_by, 'person'));
  end if;
  perform private.record_audit('fin.bill_paid', firm, 'fin_bill', b.id::text,
    jsonb_build_object('way', v_way, 'base', v_base, 'extra', v_extra, 'discount', v_discount,
                       'split', case when v_fine is not null then coalesce(v_by, 'person') end));
  return jsonb_build_object('payment', v_payment, 'entry', v_entry ->> 'id');
end
$$;

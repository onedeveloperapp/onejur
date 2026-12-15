-- Who enters in the books writes an entry by hand (FI-007): an income, an expense, a client's money or a partner's
-- money coming in or going out, or a transfer between two accounts of the firm (two legs, the same transfer id, the
-- same day). In cents, always positive here, the kind and the way giving its sign; the day of the cash and the month of
-- the competence; the category, the cost center, who, what and the case, optional where they may be; a document the
-- person sent, kept with the entry. A client's money is never revenue (it has its own kind and categories). A closed
-- month refuses a person (FI-072). What is wrong is said by the field (private.finance_entry_problem). Answers the
-- entry, or both legs. On the record, and the accounts' state in the same transaction.
create or replace function api.fin_entry_save(p_fields jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_kind text := nullif(btrim(coalesce(p_fields ->> 'kind', '')), '');
  v_way text := nullif(btrim(coalesce(p_fields ->> 'way', '')), '');
  v_account uuid;
  v_to uuid;
  v_category uuid;
  v_center uuid;
  v_case uuid;
  v_file uuid;
  v_day date;
  v_competence date;
  v_cents bigint;
  v_signed bigint;
  v_counterparty text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'counterparty', ''), '\s+', ' ', 'g')), '');
  v_description text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'description', ''), '\s+', ' ', 'g')), '');
  problem text;
  saved uuid;
  pair uuid;
  other uuid;
begin
  begin
    v_account := nullif(p_fields ->> 'account_id', '')::uuid;
    v_to := nullif(p_fields ->> 'to_account_id', '')::uuid;
    v_category := nullif(p_fields ->> 'category_id', '')::uuid;
    v_center := nullif(p_fields ->> 'cost_center_id', '')::uuid;
    v_case := nullif(p_fields ->> 'case_id', '')::uuid;
    v_file := nullif(p_fields ->> 'file_id', '')::uuid;
    v_day := nullif(p_fields ->> 'occurred_on', '')::date;
    v_competence := date_trunc('month', coalesce(nullif(p_fields ->> 'competence_on', '')::date, v_day))::date;
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  if coalesce(p_fields ->> 'cents', '') !~ '^[0-9]{1,13}$' or (p_fields ->> 'cents')::bigint = 0 then
    raise exception 'cents' using errcode = '22023';
  end if;
  v_cents := (p_fields ->> 'cents')::bigint;
  if (v_counterparty is not null and char_length(v_counterparty) > 120)
     or (v_description is not null and char_length(v_description) > 300) then
    raise exception 'text' using errcode = '22023';
  end if;
  if v_file is not null and not exists (
    select 1 from docs.files f where f.id = v_file and f.org_id = firm and f.deleted_at is null) then
    raise exception 'file' using errcode = '22023';
  end if;
  if v_day is not null and (private.finance_month_closed(firm, v_day)
                            or private.finance_month_closed(firm, v_competence)) then
    raise exception 'month_closed' using errcode = '22023';
  end if;

  if v_kind = 'transfer' then
    if v_to is null or v_to = v_account then
      raise exception 'to_account' using errcode = '22023';
    end if;
    v_category := private.finance_category(firm, 'transferencia');
    problem := coalesce(
      private.finance_entry_problem(firm, v_account, 'transfer', -v_cents, null, null, null, v_day),
      private.finance_entry_problem(firm, v_to, 'transfer', v_cents, null, null, null, v_day));
    if problem is not null then
      raise exception '%', problem using errcode = '22023';
    end if;
    pair := gen_random_uuid();
    insert into fin.entries (org_id, account_id, kind, cents, category_id, description, occurred_on, competence_on,
                             transfer_id, file_id, created_by)
    values (firm, v_account, 'transfer', -v_cents, v_category, v_description, v_day, date_trunc('month', v_day)::date,
            pair, v_file, auth.uid())
    returning id into saved;
    insert into fin.entries (org_id, account_id, kind, cents, category_id, description, occurred_on, competence_on,
                             transfer_id, created_by)
    values (firm, v_to, 'transfer', v_cents, v_category, v_description, v_day, date_trunc('month', v_day)::date, pair,
            auth.uid())
    returning id into other;
    perform private.finance_account_refresh(v_account);
    perform private.finance_account_refresh(v_to);
    perform private.record_audit('fin.transfer_written', firm, 'fin_transfer', pair::text,
      jsonb_build_object('cents', v_cents));
    return jsonb_build_object('id', saved, 'other', other, 'transfer', pair);
  end if;

  v_signed := case
    when v_kind = 'income' then v_cents
    when v_kind = 'expense' then -v_cents
    when v_kind in ('client_money', 'partner') and v_way = 'in' then v_cents
    when v_kind in ('client_money', 'partner') and v_way = 'out' then -v_cents
  end;
  if v_signed is null then
    raise exception '%', case when v_kind in ('client_money', 'partner') then 'way' else 'kind' end using errcode = '22023';
  end if;
  if v_kind = 'partner' and v_category is not null and not exists (
    select 1 from fin.categories c where c.id = v_category
      and c.kind = case when v_signed > 0 then 'partner_in' else 'partner_out' end) then
    raise exception 'category' using errcode = '22023';
  end if;
  problem := private.finance_entry_problem(firm, v_account, v_kind, v_signed, v_category, v_center, v_case, v_day);
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
  end if;
  insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, description,
                           case_id, occurred_on, competence_on, file_id, created_by)
  values (firm, v_account, v_kind, v_signed, v_category, v_center, v_counterparty, v_description, v_case, v_day,
          v_competence, v_file, auth.uid())
  returning id into saved;
  perform private.finance_account_refresh(v_account);
  if v_kind = 'client_money' then
    perform private.finance_apart_sync(firm);
  end if;
  perform private.record_audit('fin.entry_written', firm, 'fin_entry', saved::text,
    jsonb_build_object('kind', v_kind, 'cents', v_signed));
  return jsonb_build_object('id', saved);
end
$$;

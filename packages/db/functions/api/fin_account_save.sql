-- Who configures the books writes an account of the firm (FI-006): a bank, the cash, a card (with the days its bill
-- closes and falls due), a receiving account (the card machine or the way the firm takes payments outside OneJur) or a
-- custody account of clients' money; the institution, the last digits of its number (never more: no column of the
-- books keeps a bank credential) and the balance on the books' first day. The kind of an account already used never
-- changes. Answers the account; its state is written in the same transaction. On the record.
create or replace function api.fin_account_save(p_id uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_kind text := nullif(btrim(coalesce(p_fields ->> 'kind', '')), '');
  v_name text := btrim(regexp_replace(coalesce(p_fields ->> 'name', ''), '\s+', ' ', 'g'));
  v_institution text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'institution', ''), '\s+', ' ', 'g')), '');
  v_tail text := nullif(btrim(coalesce(p_fields ->> 'number_tail', '')), '');
  v_opening bigint;
  v_closing int;
  v_due int;
  prior fin.accounts;
  saved uuid;
begin
  if v_kind is null or v_kind not in ('bank', 'cash', 'card', 'receiving', 'custody') then
    raise exception 'kind' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name' using errcode = '22023';
  end if;
  if v_institution is not null and char_length(v_institution) not between 2 and 80 then
    raise exception 'institution' using errcode = '22023';
  end if;
  if v_tail is not null and v_tail !~ '^[0-9A-Za-z-]{1,8}$' then
    raise exception 'number_tail' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'opening_cents', '0') !~ '^-?[0-9]{1,13}$' then
    raise exception 'opening_cents' using errcode = '22023';
  end if;
  v_opening := coalesce(nullif(p_fields ->> 'opening_cents', ''), '0')::bigint;
  if coalesce(p_fields ->> 'closing_day', '') !~ '^([1-9]|[12][0-9]|3[01])?$'
     or coalesce(p_fields ->> 'due_day', '') !~ '^([1-9]|[12][0-9]|3[01])?$' then
    raise exception 'days' using errcode = '22023';
  end if;
  v_closing := nullif(p_fields ->> 'closing_day', '')::int;
  v_due := nullif(p_fields ->> 'due_day', '')::int;
  if v_kind = 'card' and (v_closing is null or v_due is null) then
    raise exception 'days' using errcode = '22023';
  end if;
  if v_kind <> 'card' then
    v_closing := null;
    v_due := null;
  end if;
  if p_id is null then
    insert into fin.accounts (org_id, kind, name, institution, number_tail, opening_cents, closing_day, due_day,
                              created_by)
    values (firm, v_kind, v_name, v_institution, v_tail, v_opening, v_closing, v_due, auth.uid())
    returning id into saved;
  else
    select * into prior from fin.accounts a where a.id = p_id and a.org_id = firm for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if prior.kind <> v_kind and (
      exists (select 1 from fin.entries e where e.account_id = prior.id)
      or exists (select 1 from fin.statements s where s.account_id = prior.id)) then
      raise exception 'kind_in_use' using errcode = '22023';
    end if;
    update fin.accounts
    set kind = v_kind, name = v_name, institution = v_institution, number_tail = v_tail, opening_cents = v_opening,
        closing_day = v_closing, due_day = v_due, updated_at = now()
    where id = prior.id
    returning id into saved;
  end if;
  perform private.finance_account_refresh(saved);
  perform private.finance_apart_sync(firm);
  perform private.record_audit('fin.account_saved', firm, 'fin_account', saved::text,
    jsonb_build_object('new', p_id is null, 'kind', v_kind));
  return saved;
end
$$;

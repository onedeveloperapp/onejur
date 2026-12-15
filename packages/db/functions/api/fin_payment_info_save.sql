-- Who configures the books says how the firm's client pays it (FI-034): the Pix key it already uses, of its kind and
-- checked (a CNPJ's 14 digits, a CPF by its check digits, an e-mail, a phone of 10 or 11 digits, a random key), the
-- name the bank shows, so the client checks the Pix is the firm's, and a link the firm already uses (only https); at
-- least one of the key and the link, or neither to take the way to pay away (the reminders then skip, no_way_to_pay).
-- It is all the reminder writes: OneJur never makes a Pix, a boleto or a link. Kept as the bank's app takes it. On the
-- record, never the key itself.
create or replace function api.fin_payment_info_save(p_fields jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_kind text := nullif(btrim(coalesce(p_fields ->> 'pix_kind', '')), '');
  v_key text := nullif(btrim(coalesce(p_fields ->> 'pix_key', '')), '');
  v_name text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'beneficiary', ''), '\s+', ' ', 'g')), '');
  v_link text := nullif(btrim(coalesce(p_fields ->> 'link', '')), '');
  v_digits text;
begin
  if v_key is not null then
    v_digits := regexp_replace(v_key, '[^0-9]', '', 'g');
    if v_kind is null or v_kind not in ('cnpj', 'cpf', 'email', 'phone', 'random') then
      raise exception 'pix_kind' using errcode = '22023';
    end if;
    if (v_kind = 'cnpj' and v_digits !~ '^[0-9]{14}$')
       or (v_kind = 'cpf' and not private.cpf_ok(v_digits))
       or (v_kind = 'email' and (v_key !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_key) > 120))
       or (v_kind = 'phone' and v_digits !~ '^(55)?[0-9]{10,11}$')
       or (v_kind = 'random' and lower(v_key) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      raise exception 'pix_key' using errcode = '22023';
    end if;
    v_key := case v_kind
      when 'cnpj' then v_digits
      when 'cpf' then v_digits
      when 'phone' then '+' || case when char_length(v_digits) in (10, 11) then '55' || v_digits else v_digits end
      else lower(v_key)
    end;
  else
    v_kind := null;
  end if;
  if v_name is not null and char_length(v_name) not between 2 and 120 then
    raise exception 'beneficiary' using errcode = '22023';
  end if;
  if v_link is not null and (v_link !~ '^https://[^[:space:]]+$' or char_length(v_link) not between 12 and 308) then
    raise exception 'link' using errcode = '22023';
  end if;
  update fin.firm_settings
  set pix_kind = v_kind, pix_key = v_key,
      beneficiary = case when v_key is null and v_link is null then null else v_name end,
      pay_link = v_link, payment_by = auth.uid(), payment_at = now(), updated_at = now()
  where org_id = firm;
  perform private.record_audit(case when v_key is null and v_link is null then 'fin.payment_info_removed'
                                    else 'fin.payment_info_saved' end,
    firm, 'firm', firm::text, jsonb_build_object('pix', v_kind, 'link', v_link is not null));
end
$$;

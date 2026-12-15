-- Who reads the books and is a sócio, a lawyer or the controladoria divides a case's fees with another lawyer or law
-- firm (FI-048; Estatuto da Advocacia, art. 34, III and IV: nobody without a registration at the bar divides fees, an
-- agency never): the colleague's name, a CPF or CNPJ that checks, the registration as the bar writes it (UF and number)
-- and the percent, the splits in force of the case under 100 together. Each payment of a fee of the case then owes the
-- colleague that percent, a bill to pay OneJur writes (private.finance_payment_made). The split is of what the firm
-- receives, never of the client's money. With the second factor. Answers the split.
create or replace function api.fin_fee_split_save(p_case uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view', false);
  v_name text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'name', ''), '\s+', ' ', 'g')), '');
  v_doc text := regexp_replace(coalesce(p_fields ->> 'document', ''), '\D', '', 'g');
  v_bar text := upper(btrim(regexp_replace(coalesce(p_fields ->> 'bar_registration', ''), '\s+', ' ', 'g')));
  v_percent numeric;
  v_id uuid;
begin
  if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = firm) then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_name is null or char_length(v_name) not between 3 and 120 then
    raise exception 'name' using errcode = '22023';
  end if;
  if not ((char_length(v_doc) = 11 and private.cpf_ok(v_doc)) or (char_length(v_doc) = 14 and private.finance_cnpj_ok(v_doc))) then
    raise exception 'document' using errcode = '22023';
  end if;
  v_bar := regexp_replace(v_bar, '^OAB[/ -]*', '');
  v_bar := regexp_replace(v_bar, '^([A-Z]{2})[/ -]*', '\1 ');
  if v_bar !~ '^[A-Z]{2} [0-9]{1,7}[A-Z]?$' then
    raise exception 'bar_registration' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'percent', '') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$' then
    raise exception 'percent' using errcode = '22023';
  end if;
  v_percent := (p_fields ->> 'percent')::numeric;
  if v_percent <= 0 or v_percent + coalesce((select sum(s.percent) from fin.fee_splits s
                                              where s.case_id = p_case and s.ended_at is null), 0) >= 100 then
    raise exception 'percent' using errcode = '22023';
  end if;
  insert into fin.fee_splits (org_id, case_id, name, document, bar_registration, percent, created_by)
  values (firm, p_case, v_name, v_doc, v_bar, v_percent, auth.uid())
  returning id into v_id;
  perform private.record_audit('fin.fee_split_saved', firm, 'case', p_case::text,
    jsonb_build_object('split', v_id, 'percent', v_percent));
  perform private.record_event('case', p_case::text, firm, 'case.fee_split_saved', jsonb_build_object('split', v_id));
  return v_id;
end
$$;

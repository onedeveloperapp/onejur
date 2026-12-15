-- How a case's fees or the firm's terms are written (FI-041, FI-044), read from a form and checked field by field: whole
-- cents for money, whole counts for installments and months, percents with at most two decimals; an installment count
-- with its value and a monthly fee with its months, both or neither; the success percent between 0 and 100, the
-- settlement's optional; the contract's fine from 0 to 20% and its interest from 0 to 10% a month. Raises the field a
-- form says it beside (22023).
create or replace function private.finance_fees_of(
  p_fields jsonb,
  out entry_cents bigint,
  out installments int,
  out installment_cents bigint,
  out monthly_cents bigint,
  out monthly_months int,
  out success_percent numeric,
  out success_min_cents bigint,
  out settlement_percent numeric,
  out hearing_cents bigint,
  out appeal_cents bigint,
  out late_fine_percent numeric,
  out late_interest_percent numeric)
language plpgsql immutable set search_path = ''
as $$
declare
  k text;
begin
  foreach k in array array['entry_cents', 'installment_cents', 'monthly_cents', 'success_min_cents', 'hearing_cents',
                           'appeal_cents'] loop
    if coalesce(p_fields ->> k, '') !~ '^[0-9]{0,12}$' then
      raise exception '%', k using errcode = '22023';
    end if;
  end loop;
  foreach k in array array['installments', 'monthly_months'] loop
    if coalesce(p_fields ->> k, '') !~ '^[0-9]{0,3}$' then
      raise exception '%', k using errcode = '22023';
    end if;
  end loop;
  foreach k in array array['success_percent', 'settlement_percent', 'late_fine_percent', 'late_interest_percent'] loop
    if coalesce(p_fields ->> k, '') !~ '^([0-9]{1,3}([.][0-9]{1,2})?)?$' then
      raise exception '%', k using errcode = '22023';
    end if;
  end loop;
  entry_cents := coalesce(nullif(p_fields ->> 'entry_cents', '')::bigint, 0);
  installments := coalesce(nullif(p_fields ->> 'installments', '')::int, 0);
  installment_cents := coalesce(nullif(p_fields ->> 'installment_cents', '')::bigint, 0);
  monthly_cents := coalesce(nullif(p_fields ->> 'monthly_cents', '')::bigint, 0);
  monthly_months := coalesce(nullif(p_fields ->> 'monthly_months', '')::int, 0);
  success_percent := coalesce(nullif(p_fields ->> 'success_percent', '')::numeric, 0);
  success_min_cents := coalesce(nullif(p_fields ->> 'success_min_cents', '')::bigint, 0);
  settlement_percent := nullif(p_fields ->> 'settlement_percent', '')::numeric;
  hearing_cents := coalesce(nullif(p_fields ->> 'hearing_cents', '')::bigint, 0);
  appeal_cents := coalesce(nullif(p_fields ->> 'appeal_cents', '')::bigint, 0);
  late_fine_percent := coalesce(nullif(p_fields ->> 'late_fine_percent', '')::numeric, 0);
  late_interest_percent := coalesce(nullif(p_fields ->> 'late_interest_percent', '')::numeric, 0);
  if installments > 60 or (installments = 0) <> (installment_cents = 0) then
    raise exception 'installments' using errcode = '22023';
  end if;
  if monthly_months > 120 or (monthly_months = 0) <> (monthly_cents = 0) then
    raise exception 'monthly_months' using errcode = '22023';
  end if;
  if success_percent > 100 then
    raise exception 'success_percent' using errcode = '22023';
  end if;
  if settlement_percent is not null and settlement_percent > 100 then
    raise exception 'settlement_percent' using errcode = '22023';
  end if;
  if late_fine_percent > 20 then
    raise exception 'late_fine_percent' using errcode = '22023';
  end if;
  if late_interest_percent > 10 then
    raise exception 'late_interest_percent' using errcode = '22023';
  end if;
  if entry_cents + installment_cents + monthly_cents + success_min_cents + hearing_cents + appeal_cents = 0
     and success_percent = 0 and coalesce(settlement_percent, 0) = 0 then
    raise exception 'fees_empty' using errcode = '22023';
  end if;
end
$$;

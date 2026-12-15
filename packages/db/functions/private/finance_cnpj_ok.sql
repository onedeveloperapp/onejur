-- Whether fourteen digits are a CNPJ by its two check digits (FI-048: a colleague's law firm is named by a document
-- that checks).
create or replace function private.finance_cnpj_ok(p_cnpj text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_cnpj ~ '^[0-9]{14}$'
    and p_cnpj !~ '^(.)\1{13}$'
    and (
      with d as (select array(select substr(p_cnpj, i, 1)::int from generate_series(1, 14) i) as n),
      w1 as (select array[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as w),
      w2 as (select array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as w),
      one as (select (select sum(n[i] * w[i]) from d, w1, generate_series(1, 12) i) % 11 as r),
      two as (select (select sum(n[i] * w[i]) from d, w2, generate_series(1, 13) i) % 11 as r)
      select (select n[13] from d) = (select case when r < 2 then 0 else 11 - r end from one)
         and (select n[14] from d) = (select case when r < 2 then 0 else 11 - r end from two)
    )
$$;

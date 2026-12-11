-- Whether eleven digits are a CPF by its two check digits (the rule of the Receita); a run of one digit is none.
create or replace function private.cpf_ok(p_cpf text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_cpf ~ '^[0-9]{11}$'
    and p_cpf !~ '^(.)\1{10}$'
    and (
      with d as (select array(select substr(p_cpf, i, 1)::int from generate_series(1, 11) i) as n),
      one as (select ((select sum(n[i] * (11 - i)) from d, generate_series(1, 9) i) * 10 % 11) % 10 as v),
      two as (select ((select sum(n[i] * (12 - i)) from d, generate_series(1, 10) i) * 10 % 11) % 10 as v)
      select (select n[10] from d) = (select v from one) and (select n[11] from d) = (select v from two)
    )
$$;

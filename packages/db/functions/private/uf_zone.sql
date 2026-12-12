-- The time zone of a Brazilian state (parity AT-058: a notice goes only in the hours of the client's place), from the
-- state a person's address writes; Brasília's when the state is unknown. Fernando de Noronha is Pernambuco's here.
create or replace function private.uf_zone(p_uf text) returns text
language sql immutable set search_path = ''
as $$
  select case upper(coalesce(p_uf, ''))
    when 'AC' then 'America/Rio_Branco'
    when 'AM' then 'America/Manaus'
    when 'RR' then 'America/Boa_Vista'
    when 'RO' then 'America/Porto_Velho'
    when 'MT' then 'America/Cuiaba'
    when 'MS' then 'America/Campo_Grande'
    else 'America/Sao_Paulo'
  end
$$;

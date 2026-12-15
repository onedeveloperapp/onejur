-- The line of the money in the catalog (docs/PLANO.md F10, "Testes e orçamentos"; FI-089, FI-A22): the books never
-- read OneJur's own billing and the billing never reads the books, so no function cites both schemas; and no column of
-- the books keeps a bank credential (a password, a token, a card's number, a code): of a number, only its last digits.
select plan(3);

select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('api', 'admin', 'worker', 'private', 'live')
       and p.prosrc ~ '\mfin\.' and p.prosrc ~ '\mbilling\.' $$,
  'no function reads both the books and the billing of OneJur'
);

select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('api', 'admin', 'worker', 'private', 'live')
       and p.proname ~ '^(fin|finance)_' and p.prosrc ~ '\mbilling\.' $$,
  'no function of the books names the billing'
);

select is_empty(
  $$ select c.table_schema || '.' || c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'fin'
       and c.column_name ~ '(^|_)(password|senha|token|secret|segredo|pin|cvv|cvc|otp|seed|login|card_number|numero_cartao|full_number)($|_)' $$,
  'no column of the books keeps a bank credential'
);

select * from finish();

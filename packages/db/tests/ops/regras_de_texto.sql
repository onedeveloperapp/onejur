-- The rules of text on what the database seeds (docs/PLANO.md 4.6; parity SP-043; rule 14 of ONE): no dash (U+2014,
-- U+2013), no exclamation mark, no emoji and none of the banned words in any text column of the platform's own data
-- (the schemas ref, msg and billing, which the seeds write and the screens, the e-mails and the bell show). © and →
-- stay. A firm's own data is the firm's, and is not checked here.
select plan(2);

create temp table text_problems (place text, sample text);
do $$
declare
  c record;
begin
  for c in
    select col.table_schema as s, col.table_name as t, col.column_name as n
    from information_schema.columns col
    join information_schema.tables tab using (table_schema, table_name)
    where col.table_schema in ('ref', 'msg', 'billing') and tab.table_type = 'BASE TABLE'
      and col.data_type in ('text', 'character varying')
  loop
    execute format($q$
      insert into text_problems
      select %L, left(%I, 80) from %I.%I
      where %I ~ '[—–!]' or %I ~ '[\U0001F300-\U0001FAFF☀-➿️]'
         or %I ~* '(desbloqueie|potencialize|sem esforço|soluções inovadoras)'
    $q$, c.s || '.' || c.t || '.' || c.n, c.n, c.s, c.t, c.n, c.n, c.n);
  end loop;
end
$$;

select is((select count(*)::int from text_problems), 0, 'no seeded text breaks the rules of text');
select is((select string_agg(place || ': ' || sample, ' | ') from text_problems), null, 'and none is named here');

select * from finish();

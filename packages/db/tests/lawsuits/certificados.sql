-- The lawyer's certificates (docs/PLANO.md F6; parity TB-077), with two firms: a lawyer says, for themself, the kind, who
-- issued it, until when it is valid and the checks of their computer; a certificate ending within thirty days is told
-- to them; it is removed with no kind; nothing of a lawyer is read by another; nothing of the certificate is kept.
select plan(8);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.certificate_save('pje', 'a3_token', 'Autoridade de Teste', current_date + 10,
  array['access', 'authenticator']) $$, 'the lawyer says their certificate');
select is(jsonb_array_length(api.my_certificates()), 1, 'and reads it back');
select throws_ok($$ select api.certificate_save('pje', 'pendrive', null, null, null) $$, '22023', 'certificate_invalid',
  'a kind that is not one is refused');
select tests.sign_out();
select is((select station_checked_at is not null from filing.certificate_inventory
            where user_id = tests.id('person_a')), true, 'the checks done keep their day');
select is((select count(*)::int from private.attention_certificate_expiry() a
           where a.for_user = tests.id('person_a')), 1, 'one ending within thirty days is told to the lawyer');
select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.my_certificates()), 0, 'another lawyer reads nothing of it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.certificate_save('pje', null, null, null, null) $$, 'with no kind it is removed');
select tests.sign_out();
select is((select count(*)::int from information_schema.columns where table_schema = 'filing'
           and table_name = 'certificate_inventory' and column_name ~ '(pin|senha|password|secret|key|pfx|file)'), 0,
  'and the table holds no column of a credential');

select * from finish();

-- The settings of F1 (parity ID-020, ID-021, ID-022, ID-039), with two firms: each person reads and changes only their
-- own name, time zone, WhatsApp, news and registrations at the bar, never a colleague's WhatsApp; a registration is
-- one person's in the whole platform; who manages a firm changes its name and where it is, every person of it reads
-- them, and firm B neither reads nor changes anything of A.
select plan(50);

select tests.two_firms();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');

-- The profile: the defaults until set; the name and the zone change, on the record, and the team's mark moves.
delete from ops.mark_log;
select tests.sign_in(tests.id('member_a'));
select results_eq(
  $$ select whatsapp, time_zone, news_by_email from api.my_profile() $$,
  $$ values (null::text, 'America/Sao_Paulo'::text, true) $$,
  'with nothing set, the profile reads no WhatsApp, the zone of Brasília and the news on'
);
select is(api.set_my_profile('  Marta   Exemplo ', 'America/Manaus'), 'changed', 'the name and the zone change');
select is((select display_name from api.my_profile()), 'Marta Exemplo', 'the name is kept with its spaces tidied');
select is((select time_zone from api.my_profile()), 'America/Manaus', 'the zone is kept');
select is(api.set_my_profile('Marta Exemplo', 'America/Manaus'), 'unchanged', 'the same values are unchanged');
select throws_ok($$ select api.set_my_profile('Ma', 'America/Manaus') $$, '22023', 'name_short',
  'a name under three characters is refused');
select throws_ok($$ select api.set_my_profile('Marta Exemplo', 'Lugar/Nenhum') $$, '22023', 'time_zone_invalid',
  'a zone the server does not know is refused');

-- The WhatsApp: a mobile typed any way, with or without 55; required; never a colleague's.
select is(api.set_my_whatsapp('(62) 99876-5432'), 'changed', 'a mobile typed with its marks is taken');
select is((select whatsapp from api.my_profile()), '5562998765432', 'kept as WhatsApp writes it, with 55');
select is(api.set_my_whatsapp('+55 62 99876-5432'), 'unchanged', 'the same number typed with 55 is unchanged');
select throws_ok($$ select api.set_my_whatsapp('') $$, '22023', 'whatsapp_required', 'an empty number is refused');
select throws_ok($$ select api.set_my_whatsapp('(62) 3212-3456') $$, '22023', 'whatsapp_invalid',
  'a landline is refused');
select tests.sign_out();
select is((select count(*)::int from ops.mark_log where org_id = tests.id('firm_a') and topic = 'equipe'), 1,
  'a new name moves the team''s mark of the person''s firm');
select is((select metadata -> 'fields' from ops.audit_events where action = 'core.profile_changed'
  and actor_id = tests.id('member_a') order by id limit 1), '["name", "time_zone"]'::jsonb,
  'the record names the fields that changed, never their values');
select is((select metadata from ops.audit_events where action = 'core.profile_changed'
  and actor_id = tests.id('member_a') and metadata -> 'fields' ? 'whatsapp' order by id limit 1),
  '{"fields": ["whatsapp"]}'::jsonb, 'the record of the WhatsApp never holds the number');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.set_my_whatsapp('62998765432') $$, '23505', 'whatsapp_of_colleague',
  'the titular cannot give a colleague''s WhatsApp as theirs');
select is((select whatsapp from api.my_profile()), null, 'and has none');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.set_my_whatsapp('62998765432'), 'changed', 'a person of another firm is no colleague');
select is((select count(*)::int from core.person_settings), 1, 'B reads only its own settings row');
select tests.sign_out();

-- The news: on by default, turned off and on, on the record.
delete from ops.mark_log;
select tests.sign_in(tests.id('member_a'));
select is(api.set_my_news(false), 'changed', 'the news by e-mail are turned off');
select is((select news_by_email from api.my_profile()), false, 'and read off');
select is(api.set_my_news(false), 'unchanged', 'off again is unchanged');

-- The registrations at the bar: cleaned as the bar writes them, one per state, one principal, one person's anywhere.
select tests.keep('reg_go', api.add_bar_registration('go', '012.345', 'principal'));
select results_eq($$ select uf, number, kind from api.my_bar_registrations() $$,
  $$ values ('GO'::text, '12345'::text, 'principal'::text) $$, 'kept without the zero and the dot, the state in capitals');
select throws_ok($$ select api.add_bar_registration('GO', '54321', 'suplementar') $$, '23505',
  'state_already_registered', 'a second registration in the same state is refused');
select throws_ok($$ select api.add_bar_registration('SP', '54321', 'principal') $$, '23505',
  'principal_already_registered', 'a second principal is refused');
select throws_ok($$ select api.add_bar_registration('XX', '54321', 'suplementar') $$, '22023',
  'registration_invalid', 'a state that does not exist is refused');
select throws_ok($$ select api.add_bar_registration('SP', 'abc', 'suplementar') $$, '22023',
  'registration_invalid', 'a number with no digits is refused');
select lives_ok($$ select api.add_bar_registration('SP', '123456A', 'suplementar') $$,
  'a supplementary with the section''s letter is taken');
select is((select uf from api.my_bar_registrations() limit 1), 'GO', 'the principal comes first');
select tests.sign_out();
select is((select count(*)::int from ops.mark_log where org_id = tests.id('firm_a') and topic = 'equipe'), 2,
  'each registration added moved the team''s mark, and the news moved none');
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.add_bar_registration('GO', '12345', 'principal') $$, '23505',
  'registration_in_use', 'a registration of another person is refused, without saying whose');
select throws_ok(format('select api.remove_bar_registration(%L)', tests.id('reg_go')), '22023',
  'registration_not_found', 'B cannot remove a registration of A''s person');
select is((select count(*)::int from api.my_bar_registrations()), 0, 'B reads none of them');
select is((select count(*)::int from core.bar_registrations), 0, 'nor through the table');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from core.bar_registrations where user_id = tests.id('member_a')), 2,
  'a colleague of the same firm reads the lawyer''s registrations');
select tests.sign_out();
select tests.sign_in(tests.id('member_a'));
select lives_ok(format('select api.remove_bar_registration(%L)', tests.id('reg_go')), 'the person removes their own');

-- The firm: a member reads it and changes nothing; who manages renames it and says where it is.
select is((select can_edit from api.firm_profile_view()), false, 'a member reads the firm and may not change it');
select throws_ok($$ select api.rename_firm('Outro Nome') $$, '42501', 'not_allowed', 'a member does not rename it');
select throws_ok($$ select api.set_firm_office('74000000', 'Rua Um', null, null, null, 'Goiânia', 'GO', null, null, null) $$,
  '42501', 'not_allowed', 'nor says where it is');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action in ('core.bar_registration_added',
  'core.bar_registration_removed') and actor_id = tests.id('member_a')), 3, 'each addition and removal is on the record');
select tests.sign_in(tests.id('person_a'));
select is(api.rename_firm('  Escritório   Renomeado '), 'changed', 'the titular renames the firm');
select is((select name from api.firm_profile_view()), 'Escritório Renomeado', 'with its spaces tidied');
select throws_ok($$ select api.rename_firm('A') $$, '22023', 'firm_name_invalid', 'a one-letter name is refused');
select throws_ok($$ select api.set_firm_office('74000-000', 'Rua Um', null, null, null, null, 'GO', null, null, null) $$,
  '22023', 'address_incomplete', 'an address without its city is refused');
select throws_ok($$ select api.set_firm_office(null, null, null, null, null, null, null, 'sem-arroba', null, null) $$,
  '22023', 'email_invalid', 'an e-mail without @ is refused');
select throws_ok($$ select api.set_firm_office(null, null, null, null, null, null, null, null, 'GO', null) $$,
  '22023', 'society_incomplete', 'a society''s state without its number is refused');
select is(api.set_firm_office('74.000-000', ' Rua  Um ', '10', null, 'Centro', 'Goiânia', 'go', 'Contato@Exemplo.Test',
  'GO', '1.234'), 'changed', 'the titular says where the firm is');
select results_eq(
  $$ select postal_code, street, uf, email, society_number from api.firm_profile_view() $$,
  $$ values ('74000000'::text, 'Rua Um'::text, 'GO'::text, 'contato@exemplo.test'::text, '1234'::text) $$,
  'kept cleaned: the CEP in digits, the state in capitals, the e-mail in small letters'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select name from api.firm_profile_view()), 'Escritório de Teste B', 'B reads its own firm');
select is((select count(*)::int from core.firm_profile), 0, 'and nothing of where A is');
select tests.sign_out();

select * from finish();

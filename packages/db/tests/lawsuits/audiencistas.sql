-- Who goes to a hearing with no account in OneJur (docs/PLANO.md F6; parity TB-050, TB-111), with two firms: someone
-- new given to a hearing joins the firm's list, read by who looks after the hearings with the hearings they go to;
-- corrected by name and WhatsApp, never onto another of the list's numbers; taken off only once no scheduled hearing
-- has them going; nothing crosses firms.
select plan(12);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('attendant', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant'), 'atendimento');
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, attendee_user, origin)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'conciliacao', '2099-03-10 14:00-03', 'presencial',
        tests.id('person_a'), 'person')
returning tests.keep('hearing', id);
insert into lawsuits.hearing_contacts (org_id, name, phone) values (tests.id('firm_a'), 'Pedro Lima Teste', '5562988887777')
returning tests.keep('other', id);

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.hearing_attendee(tests.id('hearing'), null, null,
  '{"name": "Ana Souza Teste", "phone": "(62) 99999-0000"}'::jsonb) $$, 'someone new goes to the hearing');
select tests.sign_out();
select tests.keep('contact', (select attendee_contact from lawsuits.hearings where id = tests.id('hearing')));
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select x ->> 'name', (x ->> 'goes')::int, x ->> 'phone'
                     from jsonb_array_elements(api.hearing_contacts()) x where x ->> 'id' = tests.id('contact')::text $$,
  $$ values ('Ana Souza Teste', 1, '5562999990000') $$, 'and joins the firm''s list, with the hearing they go to');
select throws_ok($$ select api.hearing_contact_remove(tests.id('contact')) $$, '22023', 'contact_goes',
  'nobody is taken off the list while a scheduled hearing has them going');
select throws_ok($$ select api.hearing_contact_save(tests.id('contact'), 'Ana Souza Teste', '62988887777') $$, '23505',
  'contact_phone_taken', 'nor corrected onto another''s number');
select lives_ok($$ select api.hearing_contact_save(tests.id('contact'), 'Ana Souza Lima Teste', '62 99999-1111') $$,
  'the name and the WhatsApp are corrected');
select tests.sign_out();
select results_eq($$ select name, phone from lawsuits.hearing_contacts where id = tests.id('contact') $$,
  $$ values ('Ana Souza Lima Teste', '5562999991111') $$, 'as written, the number with the country''s code');

select tests.sign_in(tests.id('attendant'));
select is(api.hearing_contacts(), null, 'who does not look after the hearings reads no list');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.hearing_contacts(), '[]'::jsonb, 'another firm reads nothing of it');
select throws_ok($$ select api.hearing_contact_save(tests.id('contact'), 'Outro Nome', '62977776666') $$, 'P0002',
  'attendee_not_found', 'nor corrects it');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.hearing_attendee(tests.id('hearing'), tests.id('person_a'), null, null) $$,
  'the hearing goes to someone of the firm');
select lives_ok($$ select api.hearing_contact_remove(tests.id('contact')) $$, 'and then they are taken off the list');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'lawsuits.hearing_contact_removed'), 1,
  'which the trail keeps');

select * from finish();

-- The firm's attendant and its colleagues outside the firm (docs/PLANO.md F4; parity AT-025, AT-028, AT-057), with two
-- firms: who manages the firm or a sócio names the assistant, a lawyer cannot, and a name that is not one is refused; a
-- colleague is registered only for an area the firm does not serve, with a way to reach them and the firm's word that
-- they know; the turn reads the name and the areas colleagues take; a referral is recorded only for a colleague still
-- on the list, of an area the firm still does not serve, and the answer goes out; removing a colleague keeps it;
-- nothing crosses firms.
select plan(22);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');

-- ---------- The attendant's name ----------

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.attendant_save('Clara') $$, '42501', 'not_allowed', 'a lawyer does not name the assistant');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.attendant_save('Clara 2!') $$, '22023', 'attendant_name_invalid', 'a name is a name');
select is(api.attendant_save('  Clara  '), 'Clara', 'who manages the firm names the assistant');
select is(api.attendant_view() ->> 'name', 'Clara', 'and the Atendente page reads it');

-- ---------- Colleagues ----------

select throws_ok($$ select api.colleague_save(null, 'Renata Exemplo', 'GO', '12345', 'Goiânia', '62999990010', null,
  array['familia'], false) $$, '22023', 'colleague_not_aware', 'the firm says the colleague knows OneJur passes the contact');
select throws_ok($$ select api.colleague_save(null, 'Renata Exemplo', 'GO', '12345', 'Goiânia', '62999990010', null,
  array['consumidor'], true) $$, '22023', 'area_served', 'never for an area the firm serves');
select throws_ok($$ select api.colleague_save(null, 'Renata Exemplo', 'GO', '12345', 'Goiânia', null, null,
  array['familia'], true) $$, '22023', 'colleague_contact_required', 'a colleague has a phone or an e-mail');
select throws_ok($$ select api.colleague_save(null, 'Renata Exemplo', 'GO', '12345', 'Goiânia', '62999990010', null,
  array['passageiro'], true) $$, '22023', 'law_area_unknown', 'never for a module''s area');
select ok(not (api.attendant_view() -> 'unserved') @> '[{"key": "passageiro"}]', 'which the page never offers');
select tests.keep('renata', api.colleague_save(null, 'Renata Exemplo', 'go', '12345', 'Goiânia', '+55 (62) 99999-0010',
  null, array['familia', 'trabalhista'], true));
select results_eq($$ select oab_uf, phone from msg.colleagues where id = tests.id('renata') $$,
  $$ values ('GO', '62999990010') $$, 'the registration and the phone as the database keeps them');
select is(jsonb_array_length(api.attendant_view() #> '{colleagues,0,areas}'), 2, 'with the areas it takes');
select is(api.colleague_save(tests.id('renata'), 'Renata Exemplo', 'GO', '12345', 'Goiânia', '62999990010', null,
  array['familia'], true), tests.id('renata'), 'a colleague is changed');
select is((select count(*)::int from msg.colleague_areas where colleague_id = tests.id('renata')), 1,
  'and an area taken off goes');
select tests.sign_out();

-- ---------- The turn and the referral ----------

select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Paulo Teste',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Preciso de ajuda com a guarda do meu filho.')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));
select is(worker.turn_target(tests.id('conv')) ->> 'attendant', 'Clara', 'the turn reads the assistant''s name');
select is(worker.turn_target(tests.id('conv')) #>> '{referable,0,law_area}', 'familia', 'and the areas colleagues take');
select is(worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'referred', 'reply', 'Indicamos a Renata.',
  'reply_mode', 'send', 'refer', jsonb_build_object('colleague_id', tests.id('renata'), 'law_area', 'trabalhista',
  'chosen_by', 'first', 'fallback', 'Uma pessoa continua.')), null) #>> '{done}', 'applied',
  'a referral of an area the colleague no longer takes is applied');
select results_eq($$ select (select count(*)::int from msg.referrals), (select count(*)::int from msg.messages
                     where conversation_id = tests.id('conv') and direction = 'out'),
                     (select waits_reason from msg.conversation_flow where conversation_id = tests.id('conv')) $$,
  $$ values (0, 0, 'Uma pessoa continua.') $$, 'with no referral, no contact sent, and a person called');
select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'referred', 'reply', 'Indicamos a Renata.',
  'reply_mode', 'draft', 'refer', jsonb_build_object('colleague_id', tests.id('renata'), 'law_area', 'familia',
  'chosen_by', 'state', 'fallback', 'Uma pessoa continua.')), null);
select results_eq($$ select r.chosen_by, r.rule, m.author, m.state from msg.referrals r
                     join msg.messages m on m.conversation_id = r.conversation_id and m.direction = 'out' $$,
  $$ values ('state', 'referral-v1', 'onejur', 'queued') $$, 'the referral is recorded, and its answer goes out');
select tests.sign_in(tests.id('person_a'));
select is(api.colleague_remove(tests.id('renata')), true, 'a colleague is taken off the list');
select is((select count(*)::int from msg.referrals where colleague_id = tests.id('renata')), 1, 'the referrals stay');
select is(jsonb_array_length(api.attendant_view() -> 'colleagues'), 0, 'and the page lists them no more');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.attendant_view() ->> 'name', null, 'another firm reads its own attendant');
select tests.sign_out();

select * from finish();

-- The Hoje's reads (docs/PLANO.md F7; parity TR-003, TR-006, TR-008, TR-009), with two firms: the numbers of a period
-- beside the span before (answered conversations, never the answers; the median waits; who waits for the team now);
-- the week's deadlines for who works them and nothing for the attendance; the cases with the empty Hoje's facts (the
-- firm's WhatsApp linked or not, an area a case can be of), the open cases where each is, as the latest says it, who
-- may bring a portfolio and when the home offers it, and the firm's modules; nothing crosses firms.
select plan(21);

select tests.two_firms();
select tests.keep('attendant', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant'), 'atendimento');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));

select tests.sign_in(tests.id('person_a'));
select is((api.home_cases() ->> 'any')::boolean, false, 'a firm with no case yet: the Hoje says OneJur waits for the first');
select is((api.home_cases() ->> 'whatsapp')::boolean, false, 'and that its WhatsApp is not linked yet');
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select is((api.home_cases() ->> 'whatsapp')::boolean, true, 'then that the first case comes by it');
select results_eq($$ select (api.home_cases() ->> 'has_area')::boolean, (api.home_cases() ->> 'can_import')::boolean,
                            (api.home_cases() ->> 'portfolio_offer')::boolean $$,
  $$ values (true, true, false) $$,
  'an area a case can be of; a partner may bring a portfolio, not offered while the firm said no previous system');
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select results_eq($$ select (api.home_cases() ->> 'any')::boolean, jsonb_array_length(api.home_cases() -> 'latest') $$,
  $$ values (true, 1) $$, 'then it lists the latest case');
select results_eq($$ select (select sum((x ->> 'count')::int)::int from jsonb_array_elements(api.home_cases() -> 'stock') x),
                            api.home_cases() -> 'latest' -> 0 ->> 'col' = api.home_cases() -> 'stock' -> 0 ->> 'col',
                            api.home_cases() -> 'latest' -> 0 ->> 'client' $$,
  $$ values (1, true, 'Maria da Silva Teste'::text) $$,
  'the open cases counted where each is, the latest saying the same place, with its client');
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
  confirmed_on, internal_on)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'Réplica', 15, 'day', current_date - 10, 'person',
  'open', current_date + 3, current_date + 3, current_date + 1);
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
insert into core.firm_operation (org_id, previous_system) values (tests.id('firm_a'), 'astrea')
on conflict (org_id) do update set previous_system = 'astrea';

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select (api.home_week() -> 'deadlines' ->> 'count')::int,
                            api.home_week() -> 'deadlines' -> 'first' -> 0 ->> 'title' $$,
  $$ values (1, 'Réplica'::text) $$, 'the week''s deadlines for who works them');
select is(api.home_cases() -> 'modules' -> 0 ->> 'key', 'passageiro', 'and the firm''s own modules, each to its cases');
select is((api.home_cases() ->> 'portfolio_offer')::boolean, true,
  'the portfolio is offered once the firm said it used another system and brought none');
select ok(api.home_numbers(now() - interval '7 days', now()) ? 'before', 'the numbers come with the span before');
select is((api.home_numbers(now() - interval '7 days', now()) -> 'now' ->> 'answered')::int, 0,
  'answered conversations count distinct conversations');
select is(api.home_numbers(now(), now() - interval '1 day'), null, 'a period that ends before it starts reads nothing');
select tests.sign_out();

-- The night's summary.
select tests.sign_in(tests.id('person_a'));
select is(api.night_summary_ask(), 'asked', 'a person asks the night''s summary');
select is(api.night_summary_ask(), 'in_course', 'and asking again says it is in course');
select tests.sign_out();
select tests.keep('summary', (select id from work.night_summaries where user_id = tests.id('person_a')));
select ok(worker.night_summary_target(tests.id('summary')) -> 'numbers' ? 'esperando_voce',
  'the worker counts the numbers, the person''s waiting among them');
select is(worker.night_summary_saved(tests.id('summary'), '{"casos_abertos": 1}'::jsonb,
  '["O OneJur abriu um caso.", ""]'::jsonb, null, null), 'written', 'the paragraphs are kept');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select api.night_summary_mine() ->> 'state', jsonb_array_length(api.night_summary_mine() -> 'paragraphs') $$,
  $$ values ('written'::text, 1) $$, 'and the person reads them, empty ones left out');
select tests.sign_out();

select tests.sign_in(tests.id('attendant'));
select is(api.home_week(), null, 'the attendance does not work the deadlines: no card, not even zero');
select results_eq($$ select (api.home_cases() ->> 'can_import')::boolean, (api.home_cases() ->> 'portfolio_offer')::boolean $$,
  $$ values (false, false) $$, 'the attendance brings no portfolio, and is offered none');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((api.home_cases() ->> 'any')::boolean, false, 'another firm reads nothing of it');
select results_eq($$ select (api.home_cases() ->> 'has_area')::boolean, jsonb_array_length(api.home_cases() -> 'stock') $$,
  $$ values (false, 0) $$, 'and, with no area of its own, reads that the areas come first');
select tests.sign_out();

select * from finish();

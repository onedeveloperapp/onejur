-- The client's link (docs/PLANO.md F3; parity CA-063, CA-064, CA-066, CA-067), with two firms: a person of the firm
-- makes the link of a case for its claimant, the token kept only as its hash; making another ends the first; saying it
-- was sent keeps the first sending; the page by token reads in one call what the client may see and nothing else,
-- counts a visit apart from the marks and moves the case on the first opening; a preview robot leaves no trace; an
-- ended or expired link says so in the firm's brand; the case's facts and top read the link; with a lawsuit in court,
-- the page reads its next hearing and its latest movements, of that case alone; the client refuses the firm's news on
-- the link, apart from the notices of their lawsuit; and nothing across firms.
select plan(47);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
insert into core.firm_brands (org_id, color, color_from) values (tests.id('firm_a'), '#1f6f5c', 'person');
insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
values (tests.id('firm_a'), 'meta', 'pn-teste-a', '5562988887777'),
       (tests.id('firm_b'), 'simulator', 'pn-teste-b', '5562988886666');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(
  tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909", "phone": "62999990000"}'::jsonb, null,
  'Nota que o cliente não vê.') ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(
  tests.id('area_b'), '{"full_name": "João Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();

-- ---------- Making ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.client_link_make(%L)', tests.id('case_a')), 'P0002', 'case_not_found',
  'another firm''s case has no link to make');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select set_config('tests.made_1', api.client_link_make(tests.id('case_a'))::text, false);
select ok(current_setting('tests.made_1')::jsonb ->> 'token' ~ '^[A-Za-z0-9_-]{32}$', 'the token comes back this once');
select ok((current_setting('tests.made_1')::jsonb ->> 'expires_at')::timestamptz between now() + interval '29 days'
  and now() + interval '31 days', 'valid for the days the platform sets');
select set_config('tests.made_2', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
select ok(exists (select 1 from core.access_links
  where token_hash = sha256(convert_to(current_setting('tests.made_1')::jsonb ->> 'token', 'UTF8')) and purpose = 'client'),
  'the link keeps only the hash of its token');
select is((select count(*)::int from ops.audit_events where action = 'cases.client_link_made' and entity_id = tests.id('case_a')::text),
  2, 'on the record');
select results_eq(
  $$ select count(*)::int, count(*) filter (where ended_at is null)::int,
            count(*) filter (where end_reason = 'renewed')::int from cases.client_link_state where case_id = tests.id('case_a') $$,
  $$ values (2, 1, 1) $$, 'a new link ends the claimant''s live one as renewed');
select is(api.link_view(current_setting('tests.made_1')::jsonb ->> 'token', true) ->> 'state', 'ended',
  'the renewed link says it ended');
select is((api.link_view(current_setting('tests.made_1')::jsonb ->> 'token', true) -> 'firm' ->> 'name'), 'Escritório de Teste A',
  'in the firm''s name');

-- ---------- The facts before the client opens ----------

select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,state}', 'open', 'the case''s facts read the live link');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,sent_at}', null, 'made and not yet sent');

-- ---------- Sending ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.client_link_sent(%L, %L)', tests.id('case_a'), 'carta'), '22023', 'invalid',
  'a way of sending that is none');
select ok(api.client_link_sent(tests.id('case_a'), 'whatsapp'), 'the person says they sent it on WhatsApp');
select ok(not api.client_link_sent(tests.id('case_a'), 'copied'), 'another sending is no new fact');
select tests.sign_out();
select is((select sent_how from cases.client_link_state where case_id = tests.id('case_a') and ended_at is null), 'whatsapp',
  'the first sending is kept');
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.client_link_sent(%L, %L)', tests.id('case_a'), 'copied'), 'P0002', 'link_not_found',
  'nor sends another firm''s link');
select tests.sign_out();

-- ---------- The page by token ----------

select is(api.link_view('nada-por-aqui-0000000000', true) ->> 'state', 'none', 'a token that opens nothing is none');
select is(api.link_view('x', true) ->> 'state', 'none', 'nor one that is no token');
select set_config('tests.token', current_setting('tests.made_2')::jsonb ->> 'token', false);
select is(api.link_view(current_setting('tests.token'), false) ->> 'state', 'open', 'a preview robot reads it open');
select ok(not exists (select 1 from cases.link_visits) and
  (select opened_at is null from cases.client_link_state where case_id = tests.id('case_a') and ended_at is null),
  'and leaves no trace');
select set_config('tests.view', api.link_view(current_setting('tests.token'), true)::text, false);
select is(current_setting('tests.view')::jsonb #>> '{person,first_name}', 'Maria', 'the client''s first name');
select is(current_setting('tests.view')::jsonb #>> '{case,area}', 'Consumidor', 'the case''s area');
select is(current_setting('tests.view')::jsonb #>> '{firm,color}', '#1f6f5c', 'the firm''s colour');
select is(current_setting('tests.view')::jsonb #>> '{firm,whatsapp}', '5562988887777', 'the firm''s WhatsApp, to talk to it');
select ok(current_setting('tests.view')::jsonb::text !~ '12345678909|Nota que o cliente|62999990000',
  'never the CPF, the firm''s note nor the phone');
select ok((select opened_at is not null from cases.client_link_state where case_id = tests.id('case_a') and ended_at is null),
  'the first opening is kept');
select is((select count(*)::int from ops.entity_events where entity_id = tests.id('case_a')::text and kind = 'case.link_opened'),
  1, 'on the case''s timeline');
select is((select count(*)::int from ops.jobs where kind = 'cases.state' and key = tests.id('case_a')::text and state = 'queued'),
  1, 'and the state is asked again');
select set_config('tests.rev', private.case_rev(tests.id('case_a'))::text, false);
select is(api.link_view(current_setting('tests.token'), true) ->> 'state', 'open', 'a second visit');
select is((select opens from cases.link_visits), 2, 'is counted');
select is(private.case_rev(tests.id('case_a'))::text, current_setting('tests.rev'), 'and moves no mark');
select is((select count(*)::int from ops.entity_events where kind = 'case.link_opened'), 1, 'nor the timeline');

-- ---------- In court ----------

insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_b'), tests.id('case_b'), '00000027720998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_b', id);
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, link, origin)
values (tests.id('firm_b'), tests.id('lawsuit_b'), tests.id('case_b'), 'instrucao', now() + interval '1 day',
        'videoconferencia', 'https://exemplo.test/sala-b', 'person'),
       (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'una', now() - interval '10 days',
        'presencial', null, 'person'),
       (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'conciliacao', now() + interval '5 days',
        'videoconferencia', 'https://exemplo.test/sala-a', 'person');
insert into lawsuits.movements (org_id, lawsuit_id, case_id, source, source_id, at, title)
select tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'stand_in', 'm-' || n, now() - (7 - n) * interval '1 day',
       'Movimento ' || n
from generate_series(1, 6) n;
insert into lawsuits.movements (org_id, lawsuit_id, case_id, source, source_id, at, title)
values (tests.id('firm_b'), tests.id('lawsuit_b'), tests.id('case_b'), 'stand_in', 'm-b', now(), 'Movimento de outra firma');
select set_config('tests.court', api.link_view(current_setting('tests.token'), false)::text, false);
select results_eq(
  $$ select h ->> 'kind', h ->> 'mode', h ->> 'link' from (select current_setting('tests.court')::jsonb -> 'hearing' h) x $$,
  $$ values ('conciliacao', 'videoconferencia', 'https://exemplo.test/sala-a') $$,
  'the next hearing to come, of this case alone, with how to attend it'
);
select is(jsonb_array_length(current_setting('tests.court')::jsonb -> 'movements'), 5, 'the latest five movements');
select is(current_setting('tests.court')::jsonb #>> '{movements,0,title}', 'Movimento 6',
  'the latest first, in the court''s words, and none of another firm');

-- ---------- The firm's news ----------

select is(api.link_marketing(current_setting('tests.token'), true), 'off',
  'the client says on the link they do not want the firm''s news');
select results_eq(
  $$ select p.marketing_off_how, (select count(*)::int from ops.audit_events e
                                  where e.action = 'core.person_marketing_off' and e.actor_type = 'client')
     from core.people p where p.full_name = 'Maria da Silva Teste' $$,
  $$ values ('link'::text, 1) $$,
  'kept as said on the link, on the record as the client''s'
);
select results_eq(
  $$ select v #>> '{marketing,off}', v #>> '{notices,stopped}'
     from (select api.link_view(current_setting('tests.token'), false) v) x $$,
  $$ values ('true', 'false') $$,
  'the page reads it, and the notices of the lawsuit go on'
);
select is(api.link_marketing(current_setting('tests.token'), false), 'on', 'and the client takes it back');

-- ---------- The top ----------

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select (link ->> 'live')::boolean, link ->> 'sent_how', (link ->> 'opens')::int, link ->> 'phone'
     from api.case_top(tests.id('case_a')) $$,
  $$ values (true, 'whatsapp', 2, '62999990000') $$,
  'the case''s top reads the link: live, sent, opened twice, with the phone to send it to'
);
select ok((select link::text !~ current_setting('tests.token') from api.case_top(tests.id('case_a'))), 'never the token');
select tests.sign_out();

-- ---------- Ending ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.client_link_end_now(%L)', tests.id('case_a')), 'P0002', 'case_not_found',
  'another firm ends nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.client_link_end_now(tests.id('case_a')), 1, 'the firm ends the link at once');
select tests.sign_out();
select is(api.link_view(current_setting('tests.token'), true) ->> 'state', 'ended', 'and it opens no more');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,state}', 'ended', 'the case reads it ended');

-- ---------- Expired ----------

select tests.sign_in(tests.id('person_a'));
select set_config('tests.made_3', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
update cases.client_link_state set expires_at = now() - interval '1 minute' where case_id = tests.id('case_a') and ended_at is null;
select is(api.link_view(current_setting('tests.made_3')::jsonb ->> 'token', true) ->> 'state', 'expired',
  'a link past its days says it expired');
select is(api.link_view(current_setting('tests.made_3')::jsonb ->> 'token', true) #>> '{firm,whatsapp}', '5562988887777',
  'with the firm''s WhatsApp to ask for a new one');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,state}', 'ended', 'and the case reads it ended');

select * from finish();

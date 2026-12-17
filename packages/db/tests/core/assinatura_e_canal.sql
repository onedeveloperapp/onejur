-- The client's signature and the channel in the firm's setup (the owner, 2026-11-20: the channel is the last step;
-- parity CA-050), with two firms: a firm owes its signature account until one is connected and its WhatsApp until a
-- number is active, each line closed and opened again by the triggers in the same write; a stand-in (the signature
-- platform's, the WhatsApp simulator) counts only while the operator keeps the firm's simulators on; the webhooks of
-- ZapSign and D4Sign read only the hash of the connection's secret, for an open envelope of that platform, and ask it
-- read again; only the app's server role reaches them; and nothing crosses firms.
select plan(22);

select tests.two_firms();

select results_eq(
  $$ select kind, subject_id from ops.attention
     where org_id = tests.id('firm_a') and kind in ('core.setup_signature', 'core.setup_channel') order by kind $$,
  $$ values ('core.setup_channel', 'canais'), ('core.setup_signature', 'assinatura') $$,
  'a new firm owes its signature account and its WhatsApp'
);
select is((select count(*)::int from ops.attention
           where org_id = tests.id('firm_b') and kind in ('core.setup_signature', 'core.setup_channel')), 2,
  'and so does B');

-- The channel: an active number of the firm.
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select ok((select done ? 'canais' from api.setup_view()), 'with the simulator linked, the step is done');
select tests.sign_out();
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_channel'),
  0, 'and its line is gone');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_b') and kind = 'core.setup_channel'),
  1, 'B still owes its own');

-- The signature account: a connected account at a signature platform.
insert into core.connections (org_id, provider, label, status, connected_at, metadata)
values (tests.id('firm_a'), 'signature.zapsign', 'ZapSign', 'connected', now(),
        jsonb_build_object('webhook_sha256', encode(sha256('segredo-da-conexao'::bytea), 'hex'), 'webhook_id', '77'));
select tests.keep('zap_a', (select id from core.connections where org_id = tests.id('firm_a')
                            and provider = 'signature.zapsign'));
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_signature'),
  0, 'a connected ZapSign account closes the signature''s line');
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'assinatura'),
  'and the step is kept as done');
update core.connections set status = 'disconnected', disconnected_at = now() where id = tests.id('zap_a');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_signature'),
  1, 'ended, the firm owes it again');
update core.connections set status = 'connected', disconnected_at = null, connected_at = now()
where id = tests.id('zap_a');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_signature'),
  0, 'connected again, the line goes again');

-- A stand-in counts only while the operator keeps the firm's simulators on.
update core.firms set stand_ins_since = null where id = tests.id('firm_a');
select private.stand_ins_switched(tests.id('firm_a'));
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_channel'),
  1, 'with the simulators off, the simulated number no longer counts');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_signature'),
  0, 'while a real signature account still does');
update core.firms set stand_ins_since = now() where id = tests.id('firm_a');
select private.stand_ins_switched(tests.id('firm_a'));
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_channel'),
  0, 'on again, the simulated number counts again');

-- An open envelope of A at ZapSign, through that account.
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('party', (select id from cases.parties where case_id = tests.id('case_a')));
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');
select worker.case_advance(tests.id('case_a'));
select tests.keep('paper_a', (select id from docs.case_papers where case_id = tests.id('case_a')));
select tests.keep('file_a', (select r.file_id from worker.paper_reserve(tests.id('paper_a'), 4000) r));
select worker.file_measured(tests.id('file_a'), repeat('a', 64), 4000, 'application/pdf', 1);
select worker.paper_issued(tests.id('paper_a'), tests.id('file_a'), 'ABCDEFGHJKMN', 'Procuração · Caso 1');
delete from docs.signature_envelopes where case_id = tests.id('case_a');
insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, connection_id, provider_id,
                                      state, signers)
select tests.id('firm_a'), tests.id('case_a'), p.id, p.document_id, 'zapsign', tests.id('zap_a'), 'zap-doc-1', 'open',
       jsonb_build_array(jsonb_build_object('party_id', tests.id('party'), 'sign_url', 'https://assinar.exemplo.test/1'))
from docs.case_papers p where p.id = tests.id('paper_a');
select tests.keep('envelope_a', (select id from docs.signature_envelopes where case_id = tests.id('case_a')));

select is(api.signature_hook_target('zapsign', tests.id('envelope_a')),
  jsonb_build_object('secret_sha256', encode(sha256('segredo-da-conexao'::bytea), 'hex'), 'provider_id', 'zap-doc-1'),
  'the webhook reads the hash of the connection''s secret and the platform''s id, never the secret');
select is(api.signature_hook_target('d4sign', tests.id('envelope_a')), null,
  'a delivery of another platform finds nothing');
select is(api.signature_hook_target('zapsign', gen_random_uuid()), null, 'nor one of an envelope that does not exist');
delete from ops.jobs where kind = 'docs.signature_sync';
select ok(api.signature_hook('zapsign', tests.id('envelope_a')), 'a checked delivery asks the envelope read again');
select results_eq(
  $$ select key, org_id from ops.jobs where kind = 'docs.signature_sync' $$,
  $$ values (tests.id('envelope_a')::text, tests.id('firm_a')) $$,
  'once, for its own firm'
);
update docs.signature_envelopes set state = 'cancelled', cancelled_at = now() where id = tests.id('envelope_a');
select is(api.signature_hook_target('zapsign', tests.id('envelope_a')), null, 'an envelope no longer open finds nothing');
select ok(not api.signature_hook('zapsign', tests.id('envelope_a')), 'and asks nothing');

-- Only the app's server role reaches them.
select ok(has_function_privilege('app_server', 'api.signature_hook_target(text, uuid)', 'execute')
          and has_function_privilege('app_server', 'api.signature_hook(text, uuid)', 'execute'),
  'the app''s server role may call the webhooks'' functions');
select ok(not has_function_privilege('authenticated', 'api.signature_hook_target(text, uuid)', 'execute')
          and not has_function_privilege('anon', 'api.signature_hook(text, uuid)', 'execute'),
  'a session may not');

-- Nothing crosses firms.
select tests.sign_in(tests.id('person_b'));
select ok(not (select done ? 'assinatura' or done ? 'canais' from api.setup_view()), 'B''s steps are its own');
select tests.sign_out();

select * from finish();

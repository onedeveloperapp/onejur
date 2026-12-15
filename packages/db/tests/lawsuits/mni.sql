-- The court's channel by the firm's credential (the owner, 2026-12-15, D53; parity TB-009, TB-078, TB-A01), with two
-- firms: a credential is given only where a court opened its channel, by who manages the firm and never by another
-- member; it is sealed under the person who started it and lives beside no other firm; once given, every lawyer of the
-- firm files there through the channel; the browser opens it only for a running batch of that court, and the use is
-- kept; a court out of reach hands the batch back, a filing with the number files the lawsuit, a refusal tells the
-- lawyer on the bell; the credential ended takes the channel away.
select plan(30);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'));
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
update ref.machine_channels set enabled = false where court = 'TJGO' and channel = 'mni';

create function pg_temp.lawsuit(p_seq int) returns uuid language plpgsql as $$
declare
  l uuid;
  f uuid;
  k uuid;
begin
  insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
  values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now()) returning id into l;
  insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (l, tests.id('firm_a'), tests.id('person_a'));
  insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
  select tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/filing_package/' || g, 'filing_package',
         'peticao.pdf', 'application/pdf', 100, repeat('e', 64), 'stored', 1, now(), now()
  from gen_random_uuid() g returning id into f;
  insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
  values (tests.id('firm_a'), l, tests.id('case_a'), 'projudi', 'built', private.lawsuit_fingerprint(l), now(),
          'protocolo-segura-v1') returning id into k;
  insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
  values (k, tests.id('firm_a'), 1, 'petition', 'Petição inicial', 'peticao.pdf', 'piece:' || p_seq, f, 100);
  return k;
end
$$;
select tests.keep('pkg1', pg_temp.lawsuit(1));
select tests.keep('pkg2', pg_temp.lawsuit(2));
select tests.keep('lawsuit1', (select lawsuit_id from filing.packages where id = tests.id('pkg1')));

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.mni_credential_begin('TJGO') $$, '22023', 'channel_closed',
  'no credential is given where the court has not opened its channel');
select tests.sign_out();
update ref.machine_channels set enabled = true, endpoint = 'https://projudi.tjgo.jus.br/IntercomunicacaoService'
where court = 'TJGO' and channel = 'mni';

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.mni_credential_begin('TJGO') $$, '42501', 'not_allowed',
  'a member who does not manage the firm gives no credential');
select is((api.mni_channels() ->> 'manages')::boolean, false, 'and is told who does');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.mni_channels() #>> '{channels,0,court}', 'TJGO', 'who manages sees the court whose channel is open');
select is(api.mni_channels() #> '{channels,0,connection}', 'null'::jsonb, 'with no credential yet');
select tests.keep('conn', (api.mni_credential_begin('TJGO') ->> 'connection_id')::uuid);
select throws_ok($$ select api.begin_connection('mni.tjgo') $$, '22023', 'provider_invalid',
  'the general door of accounts never starts one');
select tests.sign_out();

select is(worker.mni_credential_store(tests.id('firm_a'), tests.id('conn'), tests.id('person_b'), 1, repeat('A', 16), 'Y2lwaGVy',
  repeat('A', 22) || '==', repeat('A', 43) || '=', null, '{"kind": "password"}'::jsonb), 'not_allowed', 'nobody of another firm seals under it');
select is(worker.mni_credential_store(tests.id('firm_b'), tests.id('conn'), tests.id('person_a'), 1, repeat('A', 16), 'Y2lwaGVy',
  repeat('A', 22) || '==', repeat('A', 43) || '=', null, '{"kind": "password"}'::jsonb), 'not_found', 'nor under another firm''s place');
select is(worker.mni_credential_store(tests.id('firm_a'), tests.id('conn'), tests.id('person_a'), 1, repeat('A', 16), 'Y2lwaGVy',
  repeat('A', 22) || '==', repeat('A', 43) || '=', null, '{"kind": "password", "senha": "x"}'::jsonb), 'invalid_metadata',
  'a secret is never kept beside the seal');
select is(worker.mni_credential_store(tests.id('firm_a'), tests.id('conn'), tests.id('person_a'), 1, repeat('A', 16), 'Y2lwaGVy',
  repeat('A', 22) || '==', repeat('A', 43) || '=', null, '{"kind": "password"}'::jsonb), 'stored', 'who started it seals the credential');
select is(private.filing_way_of(tests.id('person_c'), tests.id('firm_a'), 'TJGO:projudi'), 'mni',
  'every lawyer of the firm files there through the channel');
select is(private.filing_way_of(tests.id('person_b'), tests.id('firm_b'), 'TJGO:projudi') = 'mni', false,
  'another firm does not');

select tests.sign_in(tests.id('person_a'));
select tests.keep('batch', api.batch_approve('TJGO', 'projudi', array[tests.id('pkg1'), tests.id('pkg2')]));
select tests.sign_out();
select results_eq($$ select b.way, (select count(*)::int from ops.jobs j where j.kind = 'filing.mni_batch'
                                    and j.key = b.id::text) from filing.batches b where b.id = tests.id('batch') $$,
  $$ values ('mni', 1) $$, 'the approved batch goes to the channel''s job');
select is(worker.mni_credential_open(tests.id('firm_a'), tests.id('conn'), tests.id('batch')) ->> 'code', 'invalid_use',
  'the credential opens for no batch that is not running');
select is(worker.mni_batch_start(tests.id('batch')) ->> 'connection_id', tests.id('conn')::text,
  'the browser takes the batch with the firm''s credential');
select is(worker.mni_credential_open(tests.id('firm_b'), tests.id('conn'), tests.id('batch')) ->> 'code', 'not_found',
  'nobody opens it from another firm');
select is(worker.mni_credential_open(tests.id('firm_a'), tests.id('conn'), tests.id('batch')) ->> 'ok', 'true',
  'it opens for the running batch');
select results_eq($$ select custody, purpose, subject_id from core.custody_uses where connection_id = tests.id('conn') $$,
  $$ values ('mni'::text, 'filing.mni'::text, tests.id('batch')) $$, 'and the use is kept with its batch');

select tests.keep('sub1', (worker.screen_batch_next(tests.id('batch'), 1) ->> 'id')::uuid);
select is(worker.screen_submission_sending(tests.id('sub1'), 1) ->> 'code', 'sending',
  'a lawsuit is marked as going with no summary held');
select is(worker.mni_submission_result(tests.id('sub1'), 1, 'unavailable', null, null, null, null), 'unavailable',
  'a court out of reach leaves the lawsuit not sent');
select results_eq($$ select (select state from filing.submissions where id = tests.id('sub1')), b.status
                     from filing.batches b where b.id = tests.id('batch') $$,
  $$ values ('reserved', 'approved') $$, 'and hands the batch back for the next try');
select is((worker.mni_batch_start(tests.id('batch')) ->> 'claim')::int, 2, 'the next try takes it again');
select tests.keep('sub1b', (worker.screen_batch_next(tests.id('batch'), 2) ->> 'id')::uuid);
select lives_ok($$ select worker.screen_submission_sending(tests.id('sub1b'), (select claims from filing.submissions
                   where id = tests.id('sub1b'))) $$, 'and sends it');
select is(worker.mni_submission_result(tests.id('sub1b'), (select claims from filing.submissions
          where id = tests.id('sub1b')), 'filed', '0000001-47.2099.8.09.0001', 'P-1', null, 'Recebida.'), 'filed',
  'the court took it');
select results_eq($$ select l.status, l.cnj, s.answer ->> 'protocol' from filing.submissions s
                     join lawsuits.lawsuits l on l.id = s.lawsuit_id where s.id = tests.id('sub1b') $$,
  $$ values ('filed', '00000014720998090001', 'P-1') $$, 'and its number files the lawsuit, with the protocol');

select tests.keep('sub2', (worker.screen_batch_next(tests.id('batch'), 2) ->> 'id')::uuid);
select lives_ok($$ select worker.screen_submission_sending(tests.id('sub2'), (select claims from filing.submissions
                   where id = tests.id('sub2'))) $$, 'the next lawsuit goes');
select is(worker.mni_submission_result(tests.id('sub2'), (select claims from filing.submissions
          where id = tests.id('sub2')), 'refused', null, null, null, 'Assunto incompatível.'), 'refused',
  'a refusal of the court is kept');
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_a')
           and message_key = 'tribunais.bell.filing_refused'), 1, 'and its lawyer is told on the bell');

select tests.sign_in(tests.id('person_a'));
select is(api.disconnect_connection(tests.id('conn')), 'disconnected', 'who manages ends the credential');
select tests.sign_out();
select is(private.filing_way_of(tests.id('person_c'), tests.id('firm_a'), 'TJGO:projudi') = 'mni', false,
  'and the channel goes away for every lawyer');

select * from finish();

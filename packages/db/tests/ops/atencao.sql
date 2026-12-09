-- What waits for a person and what Onejuri did (docs/PLANO.md 4.2), with two firms: opened and closed by commands, read
-- by whom it is for, counted by my_viewer from the same rows, and never across firms.
select plan(15);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('clerk_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('clerk_a'), 'atendimento');

-- Opened by a command of firm A: for everyone, for lawyers, for who manages, and for one person.
select tests.sign_in(tests.id('person_a'));
select ok(private.attention_open('tests.aviso', tests.id('firm_a'), 'caso', '1') > 0, 'a command opens what waits');
select is(
  private.attention_open('tests.aviso', tests.id('firm_a'), 'caso', '1', p_detail => '{"n": 2}'),
  private.attention_open('tests.aviso', tests.id('firm_a'), 'caso', '1', p_detail => '{"n": 2}'),
  'opening it again keeps one row per subject'
);
select private.attention_open('tests.so_advogado', tests.id('firm_a'), 'caso', '2');
select private.attention_open('tests.so_gestao', tests.id('firm_a'), 'conta', '3');
select private.attention_open('tests.aviso', tests.id('firm_a'), 'pessoa', '4', p_for_user => tests.id('clerk_a'));
select private.attention_open('tests.aviso', tests.id('firm_a'), 'caso', '5', p_shows_from => now() + interval '1 day');
select throws_ok(
  $$ select private.attention_open('tests.aviso', tests.id('firm_b'), 'caso', '9') $$,
  '42501', 'attention_other_firm', 'not for another firm'
);
select results_eq(
  $$ select kind from api.my_attention() order by kind $$,
  $$ values ('tests.aviso'), ('tests.so_gestao') $$,
  'the owner reads what is for everyone and what needs who manages, not what is for lawyers or another person'
);
select is((select waiting from api.my_viewer()), 2, 'my_viewer counts the same rows');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select results_eq($$ select kind from api.my_attention() order by kind $$, $$ values ('tests.aviso'), ('tests.so_advogado') $$, 'a lawyer reads what is for lawyers');
select tests.sign_out();
select tests.sign_in(tests.id('clerk_a'));
select results_eq($$ select subject_id from api.my_attention() order by subject_id $$, $$ values ('1'), ('4') $$, 'the clerk reads what is for everyone and for them');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.my_attention()), 0, 'B reads nothing of A');
select is((select waiting from api.my_viewer()), 0, 'and counts nothing');
select tests.sign_out();

-- Closed once done.
select tests.sign_in(tests.id('person_a'));
select is(private.attention_close('tests.aviso', tests.id('firm_a'), 'caso', '1'), true, 'the command closes it');
select is(private.attention_close('tests.aviso', tests.id('firm_a'), 'caso', '1'), false, 'closing again finds nothing');
select is((select waiting from api.my_viewer()), 1, 'the count follows');

-- What Onejuri did, and undone.
select tests.sign_out();
select tests.as_worker();
select set_config('tests.work_id', private.record_work('tests.feito', tests.id('firm_a'), null, 'caso', '7')::text, true);
select tests.sign_out();
select is((select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and undone_at is null), 1, 'the worker records what Onejuri did');
select ok(private.undo_work(current_setting('tests.work_id')::bigint), 'undoing marks it');
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from ops.work_ledger), 0, 'B reads nothing of A''s record');

select * from finish();

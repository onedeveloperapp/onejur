-- What waits, as the header counts it (docs/PLANO.md F7; parity TR-004, TR-012, TR-014), with two firms: an AI answer
-- waiting for another function comes to who decides for the firm as "Para conferir", shown and never counted; to the
-- function it names it counts; a line past its time turns the count red; nothing crosses firms.
select plan(6);

select tests.two_firms();
select tests.keep('colleague', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague'), 'advogado');
insert into ops.attention (org_id, kind, subject_type, subject_id, for_functions, due_at)
values (tests.id('firm_a'), 'ai.approval_waiting', 'approval', 'x1', array['advogado']::core.firm_function[], now() + interval '3 days');
insert into ops.attention (org_id, kind, subject_type, subject_id, for_user, due_at)
values (tests.id('firm_a'), 'tests.aviso', 'teste', 'late', tests.id('colleague'), now() - interval '2 days');

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select kind, counts from api.my_attention() where kind = 'ai.approval_waiting' $$,
  $$ values ('ai.approval_waiting'::text, false) $$, 'who decides sees the answer another function decides, not counted');
select is((select waiting from api.my_viewer()), 0, 'and the header does not count it');
select tests.sign_out();

select tests.sign_in(tests.id('colleague'));
select results_eq($$ select kind, counts from api.my_attention() order by kind $$,
  $$ values ('ai.approval_waiting'::text, true), ('tests.aviso'::text, true) $$, 'to the function it names, it counts');
select results_eq($$ select waiting, waiting_late from api.my_viewer() $$, $$ values (2, 1) $$,
  'and a line past its time turns the count red');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.my_attention()), 0, 'another firm sees nothing of it');
select is((select waiting_late from api.my_viewer()), 0, 'nor counts it');
select tests.sign_out();

select * from finish();

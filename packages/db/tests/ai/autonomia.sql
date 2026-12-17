-- What OneJur decides alone and the answers that wait for a person (docs/PLANO.md F2; parity IA-014 to IA-021), with
-- two firms: the catalog of the 25 decisions, OneJur deciding by default; a firm reads the core's and those of the
-- modules it has; a partner changes a decision, with the second factor in the session, among the modes it allows; the
-- desk reads; the way a decision is taken now (the firm's share, the operator's hold, a task's ceiling); the sample
-- from the content's key; an answer of a decision a person decides waits for the functions its task names, with a
-- line of attention, and a newer answer about the same subject withdraws the older; a task in shadow never waits; a
-- replay waits like any answer; a person decides once (corrected, rejected with the reason, returned with what to
-- change only where the task's code reads the note), the line closes and the task's domain takes it from there; the
-- operator holds a decision for every firm and sets a task's ceiling; the hourly check reopens a missed line; an
-- approved answer leaves past its time.
select plan(76);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('desk_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('desk_a'), 'atendimento');
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_b'), 'passageiro');
select tests.operator();

-- ---------- The catalog ----------

select is((select count(*)::int from ai.autonomy_decisions), 25, 'the catalog has the 25 decisions');
select is_empty($$ select key from ai.autonomy_decisions where default_mode <> 'auto' $$, 'OneJur decides by default');
select results_eq(
  $$ select key from ai.autonomy_decisions where module_key is not null order by key $$,
  $$ values ('file_or_hold'), ('open_case_from_djen') $$,
  'two decisions are the passenger module''s'
);
select results_eq(
  $$ select key from ai.autonomy_decisions where lawyer_act order by key $$,
  $$ values ('file_lawsuit'), ('file_or_hold'), ('piece_text'), ('sign_package') $$,
  'four are a lawyer''s own acts'
);

-- ---------- What a firm reads ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from api.firm_autonomy()), 21,
  'a firm without the module reads the 21 of the core while its books are closed');
select lives_ok($$ select api.fin_open_books((now() at time zone 'America/Sao_Paulo')::date) $$, 'its partner opens the books');
select is((select count(*)::int from api.firm_autonomy()), 23, 'and reads the books'' two decisions too (FI-081)');
select ok(
  (select bool_and(can_change and mode = 'auto' and chosen is null and not held) from api.firm_autonomy()),
  'its partner may change them, all decided by OneJur'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select key from api.firm_autonomy() offset 21 $$,
  $$ values ('open_case_from_djen'), ('file_or_hold') $$,
  'a firm with the module reads its decisions too, after the core''s'
);
select tests.sign_out();
select tests.sign_in(tests.id('desk_a'));
select ok((select bool_and(not can_change) from api.firm_autonomy()), 'the desk reads, never changes');
select throws_ok($$ select api.set_autonomy('document_check', 'approval') $$, '42501', 'not_allowed',
  'the desk changes nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.set_autonomy('document_check', 'approval') $$, '42501', 'no_firm',
  'without the second factor in the session nothing changes');
select is((select count(*)::int from api.firm_autonomy()), 0, 'nor is anything read');

-- ---------- A partner chooses ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.set_autonomy('send_client_link', 'sampled') $$, '22023', 'mode_invalid',
  'a mode the decision does not allow is refused');
select throws_ok($$ select api.set_autonomy('file_or_hold', 'approval') $$, 'P0002', 'decision_unknown',
  'a module''s decision is unknown to a firm without the module');
select throws_ok($$ select api.set_autonomy('document_check', 'sampled', 0) $$, '22023', 'sample_invalid',
  'a share outside 1 to 100 is refused');
select is(api.set_autonomy('document_check', 'approval'), 'changed', 'a partner has a person decide every document check');
select is(api.set_autonomy('document_check', 'approval'), 'unchanged', 'the same choice changes nothing');
select is(api.set_autonomy('chronology', 'sampled', 30), 'changed', 'and a person check 30% of the chronologies');
select is(api.set_autonomy('send_client_link', 'auto'), 'unchanged',
  'choosing the default where nothing was chosen changes nothing');
select results_eq(
  $$ select key, chosen, mode, sample_percent, changed_by_name is not null from api.firm_autonomy()
     where key in ('document_check', 'chronology') order by key $$,
  $$ values ('chronology', 'sampled', 'sampled', 30, true), ('document_check', 'approval', 'approval', 20, true) $$,
  'the firm reads what it chose, with who'
);
select tests.sign_out();
select results_eq(
  $$ select entity_id, metadata ->> 'to' from ops.audit_events
     where org_id = tests.id('firm_a') and action = 'ai.autonomy_changed' order by entity_id $$,
  $$ values ('chronology', 'sampled'), ('document_check', 'approval') $$,
  'each change is on the record'
);
select is((select count(*)::int from ai.firm_autonomy where org_id = tests.id('firm_b')), 0,
  'firm B''s choices are its own');

-- ---------- How a decision is taken now ----------

select results_eq($$ select mode, sample_percent from private.autonomy_mode(tests.id('firm_a'), 'chronology') $$,
  $$ values ('sampled', 30) $$, 'the firm''s share');
select results_eq($$ select mode, sample_percent from private.autonomy_mode(tests.id('firm_b'), 'chronology') $$,
  $$ values ('auto', 0) $$, 'the default where the firm chose nothing');
update ai.tasks set ceiling = 'sampled', ceiling_percent = 50 where key = 'caso.relato.cronologia';
select results_eq(
  $$ select m.mode, m.sample_percent
     from unnest(array[tests.id('firm_a'), tests.id('firm_b')]) with ordinality f (id, n)
     cross join lateral private.autonomy_mode(f.id, 'chronology') m order by f.n $$,
  $$ values ('sampled', 50), ('sampled', 50) $$,
  'a task''s ceiling in sampled holds in every firm, the larger share winning'
);
update ai.tasks set ceiling = 'autonomous', ceiling_percent = null where key = 'caso.relato.cronologia';
select results_eq(
  $$ select mode, sample_percent, decision from private.ai_task_mode(tests.id('firm_a'), 'caso.documento.leitura') $$,
  $$ values ('auto', 0, null::text) $$,
  'a task that takes no decision follows its ceiling alone'
);
select ok(
  private.sample_hit('chave', 20) = private.sample_hit('chave', 20) and not private.sample_hit('chave', 0)
    and private.sample_hit('chave', 100),
  'the sample comes from the key alone: the same key falls on the same side'
);
select ok(
  (select count(*) filter (where private.sample_hit('chave-' || i, 20)) from generate_series(1, 2000) i)
    between 300 and 500,
  'about one in five keys falls in a share of 20%'
);

-- ---------- An answer that waits ----------

select tests.as_worker();
select tests.keep('run_w', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.conferencia', repeat('1', 64),
  'ai-interactive', null, null, null, 'file', 'f-1') ->> 'run_id')::uuid);
select set_config('tests.fin', worker.ai_finish(tests.id('run_w'), 'succeeded', '{"aceito": true}', null, 'fake', 1, 1,
  0, 0)::text, true);
select tests.keep('run_wb', (worker.ai_reserve(tests.id('firm_b'), 'caso.documento.conferencia', repeat('1', 64),
  'ai-interactive', null, null, null, 'file', 'f-1') ->> 'run_id')::uuid);
select set_config('tests.fin_b', worker.ai_finish(tests.id('run_wb'), 'succeeded', '{"aceito": true}', null, 'fake', 1,
  1, 0, 0)::text, true);
select tests.sign_out();
select ok((current_setting('tests.fin')::jsonb ->> 'approval') is not null,
  'an answer of a decision a person decides waits for one');
select is(current_setting('tests.fin_b')::jsonb -> 'approval', 'null'::jsonb,
  'the same answer takes effect in a firm where OneJur decides');
select tests.keep('approval1', (current_setting('tests.fin')::jsonb ->> 'approval')::uuid);
select results_eq(
  $$ select status, task, decision, subject_type, subject_id, approver_functions from ai.approvals
     where id = tests.id('approval1') $$,
  $$ values ('pending', 'caso.documento.conferencia', 'document_check', 'file', 'f-1',
             array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]) $$,
  'it waits for the functions its task names'
);
select ok((select output_until is null and output is not null from ai.runs where id = tests.id('run_w')),
  'its answer stays on the run while it waits');
select results_eq(
  $$ select kind, for_functions from ops.attention where org_id = tests.id('firm_a') and subject_id = tests.id('approval1')::text $$,
  $$ values ('ai.approval_waiting', array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]) $$,
  'a line of attention waits for them'
);
select tests.sign_out();
select tests.sign_in(tests.id('desk_a'));
select ok(exists (select 1 from api.my_attention() where kind = 'ai.approval_waiting'),
  'the desk sees it, since its function decides');
select tests.sign_out();

-- ---------- Shadow and replay ----------

select tests.sign_out();
-- A task the operator keeps in shadow (the triage of a publication stands for one here).
update ai.tasks set shadow = true where key = 'publicacao.triagem';
select tests.sign_in(tests.id('person_a'));
select is(api.set_autonomy('publication_triage', 'approval'), 'changed', 'a partner has a person decide the triage');
select tests.as_worker();
select tests.keep('run_s', (worker.ai_reserve(tests.id('firm_a'), 'publicacao.triagem', repeat('2', 64),
  'ai-background') ->> 'run_id')::uuid);
select is(
  worker.ai_finish(tests.id('run_s'), 'succeeded', '{"categoria": "prazo"}', null, 'fake', 1, 1, 0, 0)
    - 'status' - 'priced' - 'cost_usd_micros',
  '{"approval": null, "shadow": true}'::jsonb,
  'a task in shadow only watches: its answer never waits, whatever the firm chose'
);
select set_config('tests.replay', worker.ai_reserve(tests.id('firm_a'), 'caso.documento.conferencia', repeat('1', 64),
  'ai-background', null, null, null, 'file', 'f-1')::text, true);
select tests.sign_out();
select ok(
  current_setting('tests.replay')::jsonb ->> 'kind' = 'replayed'
    and current_setting('tests.replay')::jsonb ->> 'approval' is not null,
  'a replayed answer waits like any other'
);
select tests.keep('approval2', (current_setting('tests.replay')::jsonb ->> 'approval')::uuid);
select results_eq(
  $$ select status, decision_note from ai.approvals where id = tests.id('approval1') $$,
  $$ values ('withdrawn', 'Substituída por uma resposta mais nova.') $$,
  'and withdraws the older answer about the same subject'
);
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'ai.approval_waiting'), 1,
  'one line waits, for the newest'
);

-- ---------- Deciding ----------

update ai.tasks set on_decided = 'tests.eco' where key = 'caso.documento.conferencia';
select tests.sign_out();
-- An answer the page does not decide (a triage, decided where it lives) waits beside it.
insert into ai.approvals (org_id, run_id, task, approver_functions)
values (tests.id('firm_a'), tests.id('run_s'), 'publicacao.triagem', array['socio']::core.firm_function[]);
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.decide_approval(%L, %L)', tests.id('approval2'), 'approved'), 'P0002',
  'approval_unknown', 'another firm''s answer is unknown');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select x ->> 'task', (x ->> 'can_decide')::boolean from jsonb_array_elements(api.approvals_page(1) -> 'items') x $$,
  $$ values ('caso.documento.conferencia'::text, true) $$, 'the queue lists the answer that waits, which the reader decides');
select is((api.approvals_page(1) ->> 'total')::int, 1,
  'and counts only what it decides: the triage waits where it lives, out of the page and its count');
select throws_ok(format('select api.decide_approval(%L, %L, null, %L)', tests.id('approval2'), 'returned', 'Mude.'),
  '22023', 'not_revisable', 'an answer whose task reads no note is never returned');
select throws_ok(format('select api.decide_approval(%L, %L)', tests.id('approval2'), 'rejected'), '22023',
  'reason_required', 'a refusal says why');
select throws_ok(format('select api.decide_approval(%L, %L)', tests.id('approval2'), 'talvez'), '22023',
  'verdict_invalid', 'a verdict that is none is refused');
select is(api.decide_approval(tests.id('approval2'), 'approved', '{"aceito": false}'), 'decided',
  'a person approves the answer as they corrected it');
select is(api.decide_approval(tests.id('approval2'), 'approved'), 'already_decided', 'it is decided once');
select results_eq($$ select (api.approvals_page(1) ->> 'total')::int,
                            (select x ->> 'status' from jsonb_array_elements(api.approvals_page(1) -> 'recent') x
                             where x ->> 'id' = tests.id('approval2')::text) $$,
  $$ values (0, 'approved'::text) $$, 'and, decided, it leaves the queue for the latest decided');
select tests.sign_out();
select results_eq(
  $$ select status, final_output, edited, decided_by from ai.approvals where id = tests.id('approval2') $$,
  $$ values ('approved', '{"aceito": false}'::jsonb, true, tests.id('person_a')) $$,
  'the decision keeps what holds, counted as edited, and who'
);
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'ai.approval_waiting'), 0,
  'its line closes'
);
select ok(
  (select r.output_until > now() from ai.runs r join ai.approvals a on a.run_id = r.id where a.id = tests.id('approval2')),
  'its answer follows the guard from now'
);
select results_eq(
  $$ select org_id, key from ops.jobs where kind = 'tests.eco' $$,
  format('values (%L::uuid, %L)', tests.id('firm_a'), tests.id('approval2')),
  'the task''s domain takes it from there, in the same transaction'
);
select results_eq(
  $$ select metadata from ops.audit_events where action = 'ai.approval_decided' $$,
  $$ values ('{"task": "caso.documento.conferencia", "verdict": "approved", "edited": true}'::jsonb) $$,
  'the trail keeps the decision, never the answer'
);

-- ---------- Returned with what to change ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.set_autonomy('chronology', 'approval'), 'changed', 'a partner has a person decide the chronologies');
select tests.as_worker();
select tests.keep('run_c', (worker.ai_reserve(tests.id('firm_a'), 'caso.relato.cronologia', repeat('4', 64),
  'ai-background', null, null, null, 'statement', 's-1') ->> 'run_id')::uuid);
select tests.keep('approval3', (worker.ai_finish(tests.id('run_c'), 'succeeded', '{"cronologia": "x", "perguntas": ""}',
  null, 'fake', 1, 1, 0, 0) ->> 'approval')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('desk_a'));
select ok(not exists (select 1 from api.my_attention() where kind = 'ai.approval_waiting'),
  'the desk does not see a line its function does not decide');
select throws_ok(format('select api.decide_approval(%L, %L)', tests.id('approval3'), 'approved'), '42501',
  'not_your_decision', 'nor decides it');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select x -> 'account' -> 'texts', x -> 'account' -> 'returned', x -> 'output' ->> 'cronologia'
     from jsonb_array_elements(api.approvals_page(1) -> 'items') x where x ->> 'id' = tests.id('approval3')::text $$,
  $$ values ('[]'::jsonb, 'null'::jsonb, 'x'::text) $$,
  'an order of the facts comes with what it is checked against: the accounts and what was sent back before it'
);
select throws_ok(format('select api.decide_approval(%L, %L)', tests.id('approval3'), 'returned'), '22023',
  'note_required', 'what to change is said');
select is(api.decide_approval(tests.id('approval3'), 'returned', null, 'Ponha o embarque antes do atraso.'), 'decided',
  'a lawyer returns a chronology with what to change');
select tests.sign_out();
select results_eq(
  $$ select status, final_output, decision_note from ai.approvals where id = tests.id('approval3') $$,
  $$ values ('returned', null::jsonb, 'Ponha o embarque antes do atraso.') $$,
  'it keeps the note, and nothing holds'
);
select is(private.approval_withdraw(tests.id('approval3'), 'Removido.'), false, 'only a waiting answer is withdrawn');

-- ---------- The operator ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.autonomy_hold('reply_client', true, 'A medida caiu esta semana.') $$, '42501', null,
  'a person of a firm holds nothing');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.autonomy_hold('reply_client', true, 'curta') $$, '22023', 'note_invalid',
  'the operator says why, in 8 to 500 characters');
select is(admin.autonomy_hold('reply_client', true, 'A medida caiu esta semana.'), 'changed',
  'the operator holds a decision for every firm');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select results_eq($$ select mode, held from api.firm_autonomy() where key = 'reply_client' $$,
  $$ values ('approval', true) $$, 'a firm reads it held, a person deciding it');
select tests.sign_out();
select tests.as_operator();
select is(admin.autonomy_hold('reply_client', false, 'A medida voltou ao normal.'), 'changed', 'and releases it');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select results_eq($$ select mode, held from api.firm_autonomy() where key = 'reply_client' $$,
  $$ values ('auto', false) $$, 'the firm''s choice holds again');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.ai_task_ceiling('caso.documento.leitura', 'sampled', null, 'Uma nota longa.') $$,
  '22023', 'ceiling_invalid', 'a share in sampled is said');
select is(admin.ai_task_ceiling('caso.documento.leitura', 'approval', null, 'Conferir a leitura por um tempo.'),
  'changed', 'the operator sets a task''s ceiling');
select tests.sign_out();
select results_eq(
  $$ select mode, sample_percent from private.ai_task_mode(tests.id('firm_b'), 'caso.documento.leitura') $$,
  $$ values ('approval', 100) $$,
  'which holds in every firm'
);
select results_eq(
  $$ select action from ops.audit_events
     where action in ('admin.autonomy_held', 'admin.autonomy_released', 'admin.ai_task_ceiling') order by id $$,
  $$ values ('admin.autonomy_held'), ('admin.autonomy_released'), ('admin.ai_task_ceiling') $$,
  'each act of the operator is on the record'
);

-- ---------- The hourly check and the guard ----------

select tests.as_worker();
select tests.keep('run_r', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.conferencia', repeat('3', 64),
  'ai-background', null, null, null, 'file', 'f-2') ->> 'run_id')::uuid);
select tests.keep('approval4', (worker.ai_finish(tests.id('run_r'), 'succeeded', '{"aceito": true}', null, 'fake', 1,
  1, 0, 0) ->> 'approval')::uuid);
select tests.sign_out();
-- The triage that waited where it lives leaves, so the check counts the page's answers alone.
delete from ai.approvals where task = 'publicacao.triagem';
delete from ops.attention where kind = 'ai.approval_waiting';
select tests.as_worker();
select is(worker.attention_reconcile('ai.approval_waiting'), 1, 'the hourly check opens the line a command missed');
select tests.sign_out();
select results_eq(
  $$ select subject_id, for_functions from ops.attention where kind = 'ai.approval_waiting' $$,
  format('values (%L, %L::core.firm_function[])', tests.id('approval4'), '{socio,advogado,controladoria,atendimento}'),
  'for the functions its task named'
);
update ai.approvals set decided_at = now() - interval '31 days' where id = tests.id('approval2');
select tests.as_worker();
select ok(worker.ai_output_retention() >= 1, 'the guard runs');
select tests.sign_out();
select ok(
  (select final_output is null from ai.approvals where id = tests.id('approval2'))
    and (select r.output is not null from ai.runs r join ai.approvals a on a.run_id = r.id where a.id = tests.id('approval4')),
  'an approved answer leaves past its time, and one that waits stays'
);

select * from finish();

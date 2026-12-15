-- The hiring (docs/PLANO.md F11; parity TR-067 to TR-073), with two firms: who manages the firm and the partners write
-- the vacancies, each interviewer sees only theirs and a colleague who interviews for none sees nothing of it; each
-- criterion is kept with what the rule vaga-v1 said of it and the rule's version, and a vacancy with a criterion the
-- rule flags never opens; publishing opens the public link, kept as it is; the public page shows the firm's name and
-- the vacancy, a candidacy by it takes a résumé reserved by the page, keeps the talent bank's agreement with its text,
-- refuses the same e-mail twice and enqueues OneJur's reading; only a person moves a candidate, on the record with their
-- name; OneJur's reading keeps one mark per criterion, never a score, and a person corrects one with the reason; who
-- waits nobody moved for days waits for each person who sees the vacancy; a résumé opens only to who sees its
-- candidate; who wrote on WhatsApp about the vacancy goes to its selection and the résumé of the same conversation is
-- copied to their card; closing keeps who agreed to the bank and lets the others go with their résumé; and firm B reads
-- and writes nothing of firm A's hiring.
select plan(70);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('interviewer_a', tests.person('entrevistadora.a'));
select tests.member(tests.id('firm_a'), tests.id('interviewer_a'), 'advogado');
select tests.keep('other_a', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('other_a'), 'atendimento');

-- ---------- The vacancy (TR-067) ----------

select tests.sign_in(tests.id('other_a'));
select throws_ok($$ select api.vacancy_save(null, '{"title": "Advogada júnior", "rule": "vaga-v1"}'::jsonb) $$,
  '42501', 'not_allowed', 'a colleague who neither manages the firm nor is a partner writes no vacancy');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select tests.keep('vacancy', api.vacancy_save(null, jsonb_build_object(
  'title', 'Advogada  júnior', 'bond', 'associado', 'about', 'Peças e audiências no juizado.', 'rule', 'vaga-v1',
  'criteria', jsonb_build_array(jsonb_build_object('text', 'OAB ativa', 'factor', null),
                                jsonb_build_object('text', 'Até 30 anos', 'factor', 'idade')),
  'interviewers', jsonb_build_array(tests.id('interviewer_a')))));
select is((select title || '|' || status from work.vacancies where id = tests.id('vacancy')), 'Advogada júnior|draft',
  'a vacancy is written as a draft, its title on one line');
select is((select array_agg(coalesce(factor, '-') || '/' || rule_version order by position) from work.vacancy_criteria
           where vacancy_id = tests.id('vacancy')), array['-/vaga-v1', 'idade/vaga-v1'],
  'each criterion is kept with what the rule said of it and the rule''s version');
select throws_ok(format($$ select api.vacancy_publish(%L, 'vaga-v1', %L::jsonb) $$, tests.id('vacancy'),
  (select jsonb_agg(jsonb_build_object('id', id, 'factor', case when position = 2 then 'idade' end))
   from work.vacancy_criteria where vacancy_id = tests.id('vacancy'))),
  '22023', 'protected_criterion', 'a vacancy with a criterion the rule flags never opens');
select throws_ok(format($$ select api.vacancy_publish(%L, 'vaga-v1', '[]'::jsonb) $$, tests.id('vacancy')),
  '22023', 'criteria_changed', 'publishing takes what the rule said of each criterion of the vacancy, no fewer');
select lives_ok(format($$ select api.vacancy_save(%L, %L::jsonb) $$, tests.id('vacancy'), jsonb_build_object(
  'title', 'Advogada júnior', 'bond', 'associado', 'about', 'Peças e audiências no juizado.', 'rule', 'vaga-v1',
  'criteria', jsonb_build_array(jsonb_build_object('text', 'OAB ativa', 'factor', null),
                                jsonb_build_object('text', 'Prática em juizado', 'factor', null)),
  'interviewers', jsonb_build_array(tests.id('interviewer_a')))), 'the draft is written again with its criteria');
select throws_ok($$ select api.vacancy_save(null, '{"title": "X", "rule": "vaga-v1"}'::jsonb) $$,
  '22023', 'title_invalid', 'a title has 2 to 120 letters');
select throws_ok($$ select api.vacancy_save(null, '{"title": "Vaga", "bond": "chefe", "rule": "vaga-v1"}'::jsonb) $$,
  '22023', 'bond_invalid', 'the bond is one of the Time''s');
select throws_ok(format($$ select api.vacancy_save(null, %L::jsonb) $$, jsonb_build_object('title', 'Vaga',
  'rule', 'vaga-v1', 'interviewers', jsonb_build_array(tests.id('person_b')))),
  '22023', 'interviewers_invalid', 'an interviewer is a person of the firm');
select set_config('tests.token', api.vacancy_publish(tests.id('vacancy'), 'vaga-v1',
  (select jsonb_agg(jsonb_build_object('id', id, 'factor', null)) from work.vacancy_criteria
   where vacancy_id = tests.id('vacancy'))), true);
select is((select status || '|' || rule_version from work.vacancies where id = tests.id('vacancy')), 'open|vaga-v1',
  'published, the vacancy opens with the rule''s version');
select is((select token from api.vacancies() where id = tests.id('vacancy')), current_setting('tests.token'),
  'who manages the selection reads the link to copy');
select tests.sign_out();
select is((select l.token from core.access_links l join work.vacancies v on v.link_id = l.id
           where v.id = tests.id('vacancy')), current_setting('tests.token'),
  'its public link keeps the token as it is, beside its hash');
select is((select l.token_hash from core.access_links l join work.vacancies v on v.link_id = l.id
           where v.id = tests.id('vacancy')), sha256(convert_to(current_setting('tests.token'), 'UTF8')),
  'and the hash every link keeps');
select is((select count(*)::int from ops.audit_events where org_id = tests.id('firm_a')
           and action in ('work.vacancy_created', 'work.vacancy_saved', 'work.vacancy_published')), 3,
  'written, written again and published, on the record');

-- Who sees the vacancy.
select tests.sign_in(tests.id('other_a'));
select is((select count(*)::int from api.vacancies()), 0, 'a colleague who interviews for none sees no vacancy');
select is((select manages from api.hiring_seen()), false, 'and is no manager of the selection');
select tests.sign_out();
select tests.sign_in(tests.id('interviewer_a'));
select is((select count(*)::int from api.vacancies()), 1, 'the interviewer sees the vacancy they interview for');
select is((select interviews from api.hiring_seen()), 1, 'and the page says they interview for one');
select throws_ok(format($$ select api.vacancy_close(%L) $$, tests.id('vacancy')), '42501', 'not_allowed',
  'an interviewer does not close the vacancy');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.vacancies()), 0, 'firm B reads no vacancy of firm A');
select throws_ok(format($$ select api.vacancy_save(%L, '{"title": "Vaga de B", "rule": "vaga-v1"}'::jsonb) $$,
  tests.id('vacancy')), 'P0002', 'not_found', 'nor writes one');
select tests.sign_out();

-- ---------- The public page and the candidacy (TR-068) ----------

select is(api.vacancy_link_view(current_setting('tests.token')) ->> 'state', 'open', 'the public link opens the vacancy');
select is(api.vacancy_link_view(current_setting('tests.token')) #>> '{firm,name}', 'Escritório de Teste A',
  'in the firm''s name');
select is(api.vacancy_link_view(current_setting('tests.token')) #>> '{vacancy,title}', 'Advogada júnior',
  'with the vacancy''s title');
select is(api.vacancy_link_view('um-token-que-nao-abre-nada-aqui') ->> 'state', 'none',
  'a token that opens nothing says none');
select tests.keep('file_1', (select file_id from api.vacancy_apply_reserve(current_setting('tests.token'),
  'curriculo.pdf', 'application/pdf', 2000)));
select throws_ok(format($$ select * from api.vacancy_apply_reserve(%L, 'foto.png', 'image/png', 2000) $$,
  current_setting('tests.token')), '22023', 'type_not_allowed', 'a résumé is a PDF or a Word document');
select throws_ok(format($$ select api.vacancy_apply(%L, '{"name": "Candidata Teste", "email": "candidata@exemplo.test",
  "phone": "(62) 99999-0001"}'::jsonb, null) $$, current_setting('tests.token')), '22023', 'file_invalid',
  'a candidacy comes with its résumé');
select is(api.vacancy_apply(current_setting('tests.token'), jsonb_build_object('name', 'Candidata  Teste',
  'email', 'Candidata@Exemplo.test', 'phone', '(62) 99999-0001', 'bank', 'true',
  'bank_text', 'Aceito que o escritório guarde meu currículo no banco de talentos.'), tests.id('file_1')), 'applied',
  'a person applies by the link');
select throws_ok(format($$ select api.vacancy_apply(%L, '{"name": "Outra Teste", "email": "candidata@exemplo.test",
  "phone": "62999990002"}'::jsonb, %L) $$, current_setting('tests.token'),
  (select file_id from api.vacancy_apply_reserve(current_setting('tests.token'), 'cv.pdf', 'application/pdf', 10))),
  '22023', 'already_applied', 'the same e-mail twice on a vacancy is refused');
select tests.keep('file_2', (select file_id from api.vacancy_apply_reserve(current_setting('tests.token'),
  'curriculo.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 3000)));
select is(api.vacancy_apply(current_setting('tests.token'), jsonb_build_object('name', 'Candidato Sem Banco',
  'email', 'sem.banco@exemplo.test', 'phone', '62999990003', 'bank', 'false'), tests.id('file_2')), 'applied',
  'another person applies, with no agreement to the bank');
select tests.sign_out();
select tests.keep('cand_1', (select id from work.candidates where email = 'candidata@exemplo.test'));
select tests.keep('cand_2', (select id from work.candidates where email = 'sem.banco@exemplo.test'));
select is((select name || '|' || phone || '|' || source || '|' || stage || '|' || reading from work.candidates
           where id = tests.id('cand_1')), 'Candidata Teste|62999990001|site|inscritos|waiting',
  'the candidate enters the first column, OneJur''s reading waiting');
select is((select bank_text from work.candidates where id = tests.id('cand_1')),
  'Aceito que o escritório guarde meu currículo no banco de talentos.', 'the agreement is kept with the text read');
select is((select bank_agreed_at is null from work.candidates where id = tests.id('cand_2')), true,
  'with no agreement, none is kept');
select is((select count(*)::int from ops.jobs where kind = 'work.resume_read'
           and key in (tests.id('cand_1')::text, tests.id('cand_2')::text)), 2, 'OneJur''s reading is enqueued');
select is((select count(*)::int from ops.jobs where kind = 'docs.file_measure' and key = tests.id('file_1')::text), 1,
  'and the résumé is measured');
select is((select actor_type from ops.entity_events where entity_type = 'candidate'
           and entity_id = tests.id('cand_1')::text and kind = 'candidate.applied'), 'client',
  'the candidacy is on the candidate''s history as the person outside the firm');

-- ---------- The board (TR-070) and what waits (TR-073) ----------

select tests.sign_in(tests.id('interviewer_a'));
select is((select count(*)::int from api.vacancy_candidates(tests.id('vacancy'))), 2,
  'the interviewer sees the vacancy''s candidates');
select is(api.candidate_move(tests.id('cand_1'), 'triagem'), 'triagem', 'and moves one');
select throws_ok(format($$ select api.candidate_move(%L, 'promovido') $$, tests.id('cand_1')), '22023',
  'stage_invalid', 'only to a column of the board');
select tests.sign_out();
select is((select actor_type || '|' || (actor_id = tests.id('interviewer_a'))::text || '|' || (detail ->> 'to')
           from ops.entity_events where entity_type = 'candidate' and entity_id = tests.id('cand_1')::text
           and kind = 'candidate.moved'), 'person|true|triagem', 'the move is on the history with the person''s name');

select tests.sign_in(tests.id('other_a'));
select is((select count(*)::int from api.vacancy_candidates(tests.id('vacancy'))), 0,
  'a colleague who interviews for none sees no candidate');
select throws_ok(format($$ select api.candidate_move(%L, 'teste') $$, tests.id('cand_1')), '42501', 'not_allowed',
  'nor moves one');
select is((select count(*)::int from docs.files where id = tests.id('file_1')), 0, 'nor opens a résumé');
select tests.sign_out();
select tests.sign_in(tests.id('interviewer_a'));
select is((select count(*)::int from docs.files where id = tests.id('file_1')), 1,
  'the interviewer opens the résumé of their vacancy''s candidate');
select tests.sign_out();

update work.candidates set moved_at = now() - interval '4 days' where id = tests.id('cand_2');
select private.vacancy_attention_sync(tests.id('vacancy'));
select is((select array_agg(for_user order by for_user) from ops.attention where kind = 'work.candidatos_parados'
           and org_id = tests.id('firm_a')),
  (select array_agg(x order by x) from unnest(array[tests.id('person_a'), tests.id('interviewer_a')]) x),
  'a candidate nobody moved for days waits for each person who sees the vacancy, and nobody else');
select is((select detail ->> 'count' from ops.attention where kind = 'work.candidatos_parados'
           and for_user = tests.id('interviewer_a')), '1', 'with how many wait');
select is((select count(*)::int from ops.attention a where a.kind = 'work.candidatos_parados'
           and not exists (select 1 from private.attention_candidates_waiting() d
                           where d.org_id = a.org_id and d.subject_id = a.subject_id)), 0,
  'the hourly check''s predicate says the same');

-- ---------- OneJur's reading (TR-069) and a mark corrected ----------

select set_config('tests.marks', (select jsonb_agg(jsonb_build_object('criterion', id,
  'state', case when position = 1 then 'met' else 'unknown' end,
  'excerpt', case when position = 1 then 'Inscrita na OAB/GO' else '' end))
  from work.vacancy_criteria where vacancy_id = tests.id('vacancy'))::text, true);
select tests.as_worker();
select ok(worker.resume_read_target(tests.id('cand_1')) ? 'criteria'
          and not (worker.resume_read_target(tests.id('cand_1')) ? 'name'),
  'what OneJur reads is the résumé and the criteria, never the person''s name');
select is(worker.resume_read_save(tests.id('cand_1'), null, current_setting('tests.marks')::jsonb, null), 'read',
  'the reading is kept');
select is(worker.resume_read_save(tests.id('cand_2'), null, '[]'::jsonb, 'inline_images'), 'failed',
  'a file that cannot go without its picture is not read, with why');
select tests.sign_out();
select is((select array_agg(m.state || ':' || coalesce(m.excerpt, '-') order by c.position) from work.candidate_marks m
           join work.vacancy_criteria c on c.id = m.criterion_id where m.candidate_id = tests.id('cand_1')),
  array['met:Inscrita na OAB/GO', 'unknown:-'], 'one mark per criterion, with its excerpt; none for what was not informed');
select is((select count(*)::int from ops.work_ledger where kind = 'work.resume_read' and org_id = tests.id('firm_a')), 1,
  'the reading is on the record of OneJur''s work');
select tests.sign_in(tests.id('interviewer_a'));
select lives_ok(format($$ select api.candidate_mark_correct(%L, 'met', 'Disse na entrevista que atua no juizado.') $$,
  (select m.id from work.candidate_marks m join work.vacancy_criteria c on c.id = m.criterion_id
   where m.candidate_id = tests.id('cand_1') and c.position = 2)), 'a person corrects a mark with the reason');
select throws_ok(format($$ select api.candidate_mark_correct(%L, 'unmet', 'ok') $$,
  (select m.id from work.candidate_marks m join work.vacancy_criteria c on c.id = m.criterion_id
   where m.candidate_id = tests.id('cand_1') and c.position = 1)), '22023', 'reason_invalid',
  'never without a reason');
select tests.sign_out();
select is((select by_one::text || '|' || corrected_reason from work.candidate_marks m
           join work.vacancy_criteria c on c.id = m.criterion_id where m.candidate_id = tests.id('cand_1') and c.position = 2),
  'false|Disse na entrevista que atua no juizado.', 'the mark says it was a person''s');

-- ---------- The candidate who wrote on WhatsApp (TR-072) ----------

insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
values (tests.id('firm_a'), 'simulator', 'sim-vagas-a', '5562900000201') returning tests.keep('number_a', id);
insert into msg.conversations (org_id, number_id, wa_id, profile_name)
values (tests.id('firm_a'), tests.id('number_a'), '5562999990009', 'Pessoa Do Zap Teste')
returning tests.keep('conv', id);
insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
values (tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/whatsapp_media/' || gen_random_uuid(),
  'upload', 'cv.pdf', 'application/pdf', 500, repeat('c', 64), 'stored', now(), now())
returning tests.keep('media', id);
insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, media_file_id)
values (tests.id('firm_a'), tests.id('conv'), tests.id('number_a'), 'in', 'document', 'received', 'client', tests.id('media'))
returning tests.keep('message', id);
select is(private.candidate_from_conversation(tests.id('firm_a'), tests.id('conv'), tests.id('vacancy')) ->> 'code',
  'added', 'who wrote about the vacancy goes to its selection');
select tests.keep('cand_zap', (select id from work.candidates where conversation_id = tests.id('conv')));
select is((select name || '|' || phone || '|' || source from work.candidates where id = tests.id('cand_zap')),
  'Pessoa Do Zap Teste|5562999990009|whatsapp', 'with the conversation''s name and number');
select is(private.candidate_from_conversation(tests.id('firm_a'), tests.id('conv'), tests.id('vacancy')) ->> 'code',
  'already_applied', 'once per number');
select is((select payload ->> 'file' from ops.jobs where kind = 'work.resume_from_conversation'
           and key = tests.id('cand_zap')::text), tests.id('media')::text,
  'the résumé the conversation brought is copied to the card');
select is(private.candidate_resume_from_conversation(tests.id('firm_a'), tests.id('message')), 'copying',
  'and a résumé sent after is copied too');
select tests.as_worker();
select tests.keep('copy', (worker.resume_copy_reserve(tests.id('cand_zap'), tests.id('media')) ->> 'file_id')::uuid);
select is(worker.resume_copy_joined(tests.id('cand_zap'), tests.id('copy'), tests.id('media'), repeat('c', 64), 500),
  'attached', 'the copy whose hash is the original''s becomes the résumé');
select tests.sign_out();
select is((select reading || '|' || (resume_file_id = tests.id('copy'))::text from work.candidates
           where id = tests.id('cand_zap')), 'waiting|true', 'and OneJur reads it as any résumé');

-- ---------- Closing and the talent bank (TR-071) ----------

select tests.sign_in(tests.id('person_a'));
select is((api.vacancy_close(tests.id('vacancy')) ->> 'removed')::int, 2,
  'closing lets go who did not agree to the talent bank');
select is((select id from api.talent_bank()), tests.id('cand_1'), 'who agreed stays in the talent bank');
select tests.sign_out();
select is((select count(*)::int from work.candidates where id in (tests.id('cand_2'), tests.id('cand_zap'))), 0,
  'with their candidacy');
select is((select count(*)::int from docs.files where id in (tests.id('file_2'), tests.id('copy'))), 0,
  'and their résumé''s row');
select is((select count(*)::int from ops.jobs where kind = 'ops.storage_remove'
           and payload ->> 'path' like '%' || tests.id('file_2')::text), 1, 'its bytes removed by the queue');
select is((select count(*)::int from ops.attention where kind = 'work.candidatos_parados'
           and org_id = tests.id('firm_a')), 0, 'what waited of the vacancy closes');
select is(api.vacancy_link_view(current_setting('tests.token')) ->> 'state', 'closed', 'its link says it closed');
select throws_ok(format($$ select * from api.vacancy_apply_reserve(%L, 'cv.pdf', 'application/pdf', 10) $$,
  current_setting('tests.token')), '42501', 'link_closed', 'and takes no résumé');

select * from finish();

-- The people who work in the firm and the month's payroll (docs/PLANO.md F11; parity TR-059, TR-061 to TR-063, TR-065,
-- TR-066, TR-073), with two firms: every person of the firm reads its Time, the CPF, the document and the reason of an
-- exit only who manages the team, never a salary; who manages admits from the document OneJur read or typed, with the
-- invitation in the same transaction, and the account that accepts takes the person admitted; the bond, the title and
-- the cost centre change only by who manages; an exit has its day and reason, never the titular's, never one's own, a
-- manager's only by the titular, and OneJur ends the access on its day (the job at the start of the day in Brasília,
-- the net for what was lost); an account taken out stays in the Time; the payroll is read only by who reads the books
-- and written only by who enters in them; the report read becomes the month's lines, matched by the CPF and by the
-- whole name, each value marked as read; the month closes only when everything is the Time's or set aside and every
-- value is there, and its bills are the books' (the net on the day of pay, the charges on the 20th, the benefits on the
-- day of pay, by cost centre); the open month that ended waits for who enters in the books, and a closed one never
-- changes; firm B reads and changes nothing of A.
select plan(86);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('admin_a', tests.person('admin.a'));
select tests.keep('admin2_a', tests.person('admin.dois'));
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.keep('control_a', tests.person('controladoria.a'));
select tests.keep('viewer_a', tests.person('atendente.a'));
select tests.keep('gone_a', tests.person('saindo.a'));
select tests.keep('newcomer', tests.person('nova.pessoa'));
select tests.member(tests.id('firm_a'), tests.id('admin_a'), 'advogado', 'admin');
select tests.member(tests.id('firm_a'), tests.id('admin2_a'), 'controladoria', 'admin');
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.member(tests.id('firm_a'), tests.id('control_a'), 'controladoria');
select tests.member(tests.id('firm_a'), tests.id('viewer_a'), 'atendimento');
select tests.member(tests.id('firm_a'), tests.id('gone_a'), 'atendimento');

create function pg_temp.file(p_firm uuid, p_purpose text) returns uuid
language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'documento.pdf',
    'application/pdf', 1000, repeat('b', 64), 'stored', now(), now());
  return v;
end
$$;
select tests.keep('admission_file', pg_temp.file(tests.id('firm_a'), 'team'));
select tests.keep('payroll_file', pg_temp.file(tests.id('firm_a'), 'payroll'));
select tests.keep('payroll_file_2', pg_temp.file(tests.id('firm_a'), 'payroll'));

-- ---------- The Time ----------

select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from api.team_people()), 7, 'every person of A reads the Time: its seven members');
select is((select bond from api.team_people() where user_id = tests.id('person_a')), 'socio',
  'a partner''s bond is the partner''s');
select is((select manages from api.team_frame()), false, 'a lawyer does not manage the team');
select is((select people from api.team_frame()), 7, 'and the Time''s number is its list');
select is((select hiring from api.team_frame()), false, 'a lawyer who interviews for nothing has no tab of vacancies');
select throws_ok($$ select * from api.team_admit('{"name": "Alguém Teste", "bond": "empregado"}') $$, '42501',
  'not_allowed', 'only who manages the team admits');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'), 'aal1');
select is((select count(*)::int from api.team_people()), 0, 'at aal1 the Time reads nothing');
select tests.sign_out();
-- The tab of the vacancies (part vagas): who manages the selection, and who interviews for a vacancy not closed.
insert into work.vacancies (org_id, title) values (tests.id('firm_a'), 'Vaga de Teste') returning tests.keep('vacancy', id);
insert into work.vacancy_interviewers (org_id, vacancy_id, user_id)
values (tests.id('firm_a'), tests.id('vacancy'), tests.id('control_a'));
select tests.sign_in(tests.id('control_a'));
select is((select hiring from api.team_frame()), true, 'who interviews for a vacancy not closed has the tab of vacancies');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select hiring from api.team_frame()), true, 'and so has who manages the selection');
select tests.sign_out();

-- ---------- Admission from the document ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('admission_read', api.team_admission_read(tests.id('admission_file')));
select is(api.team_admission_read(tests.id('admission_file')), tests.id('admission_read'),
  'the same document asked again answers the reading already asked');
select tests.sign_out();
select ok(exists (select 1 from ops.jobs where kind = 'ai.document_read' and key = tests.id('admission_read')::text),
  'OneJur reads it on the interactive lane');
select tests.as_worker();
select ok(worker.document_read_done(tests.id('admission_read'), null, true, null,
  '{"isAdmission": true, "name": "Recepção Teste Silva", "cpf": "52998224725", "admittedOn": "", "jobTitle": "Recepcionista", "bond": "empregado", "note": ""}'::jsonb),
  'the reading is done with what passed the form''s checks');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from ai.document_reads where reading = 'admission'), 0,
  'what OneJur read of an admission is not read by who does not manage the team');
select is((select count(*)::int from docs.files where purpose = 'team'), 0, 'nor the document');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from api.team_admit('{"name": "Recepção Teste Silva", "bond": "empregado", "cpf": "111.111.111-11"}') $$,
  '22023', 'cpf', 'a CPF whose digits do not check is refused');
select throws_ok($$ select * from api.team_admit('{"name": "Recepção Teste Silva"}') $$, '22023', 'bond',
  'an admission says the bond');
select tests.keep('reception', (select person_id from api.team_admit(jsonb_build_object(
  'name', 'Recepção Teste Silva', 'bond', 'empregado', 'cpf', '529.982.247-25', 'job_title', 'Recepcionista',
  'file_id', tests.id('admission_file'), 'admitted_on', current_setting('tests.today')))));
select is((select count(*)::int from api.team_admit(jsonb_build_object(
  'name', 'Nova Pessoa Teste', 'bond', 'associado', 'email', 'nova.pessoa@exemplo.test', 'uses_onejur', true,
  'firm_function', 'advogado')) where invitation_id is not null and token is not null), 1,
  'who will use OneJur is invited in the same transaction, the link given back');
select throws_ok($$ select * from api.team_admit('{"name": "Nova Pessoa Teste", "bond": "associado", "email": "nova.pessoa@exemplo.test"}') $$,
  '23505', 'already_in_team', 'an address already in the Time is not admitted twice');
select throws_ok($$ select * from api.team_admit('{"name": "Sem Função Teste", "bond": "associado", "email": "sem.funcao@exemplo.test", "uses_onejur": true}') $$,
  '22023', 'firm_function', 'who will use OneJur gets a function');
select throws_ok(format($$ select * from api.team_admit('{"name": "Outra Teste", "bond": "empregado", "file_id": "%s"}') $$,
  tests.id('admission_file')), '22023', 'file_id', 'a document kept with one person is no other''s');
select is((select count(*)::int from api.team_frame() where admissions = 1 and invitations = 1), 1,
  'who manages counts the open invitation and the admission going on');
select tests.sign_out();
select is((select cpf from work.team_people where id = tests.id('reception')), '52998224725',
  'who works with no account is admitted, the CPF kept as digits');
select ok(exists (select 1 from ops.work_ledger where kind = 'work.team_admission_read'
                  and subject_id = tests.id('reception')::text and assisted),
  'the admission from the document counts as OneJur''s reading, approved by a person');
select is((select count(*)::int from ops.audit_events where action = 'work.team_admitted'
           and org_id = tests.id('firm_a')), 2, 'each admission on the trail');

-- ---------- What only who manages the team reads, and never a salary ----------

select tests.sign_in(tests.id('person_a'));
select is((select cpf from api.team_people() where id = tests.id('reception')), '52998224725',
  'who manages the team reads the CPF');
select is((select file_id from api.team_people() where id = tests.id('reception')), tests.id('admission_file'),
  'and the document');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is((select cpf from api.team_people() where id = tests.id('reception')), null::text,
  'a lawyer reads no CPF');
select is((select file_id from api.team_people() where id = tests.id('reception')), null::uuid, 'nor the document');
select throws_ok($$ select cpf from work.team_people $$, '42501', null, 'nor the column itself');
select tests.sign_out();
select is((select count(*)::int from pg_proc p, unnest(coalesce(p.proargnames, '{}')) a
           where p.pronamespace = 'api'::regnamespace and p.proname in ('team_people', 'team_frame')
             and a ~ '(cents|salar|gross|net)'),
  0, 'the Time never carries a salary');

-- ---------- The account that accepts takes the person admitted ----------

select tests.keep('newcomer_inv', (select id from core.invitations where email = 'nova.pessoa@exemplo.test'
                                    and accepted_at is null and revoked_at is null));
select tests.sign_in(tests.id('newcomer'));
select is(api.accept_invitation(tests.id('newcomer_inv')), tests.id('firm_a'),
  'the person admitted joins by the invitation');
select tests.sign_out();
select is((select count(*)::int from work.team_people where org_id = tests.id('firm_a')
           and email = 'nova.pessoa@exemplo.test' and user_id = tests.id('newcomer') and bond = 'associado'), 1,
  'and the account is the row admitted, with its bond');

-- ---------- The bond ----------

insert into fin.cost_centers (org_id, name) values (tests.id('firm_a'), 'Administrativo Teste')
returning tests.keep('center_a', id);
insert into fin.cost_centers (org_id, name) values (tests.id('firm_b'), 'Centro de B')
returning tests.keep('center_b', id);
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.team_person_save(%L, '{"bond": "associado"}') $$, tests.id('lawyer_a')),
  '42501', 'not_allowed', 'only who manages the team changes a bond');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok(format($$ select api.team_person_save(%L, '{"bond": "associado", "job_title": "Advogada associada"}') $$,
  tests.id('lawyer_a')), 'a member the Time had no row of gets one, with the bond');
select is((select bond || ' · ' || job_title from api.team_people() where user_id = tests.id('lawyer_a')),
  'associado · Advogada associada', 'the bond and the title are the Time''s');
select throws_ok(format($$ select api.team_person_save(%L, '{"bond": "chefe"}') $$, tests.id('lawyer_a')),
  '22023', 'bond', 'a bond is one of the five');
select throws_ok(format($$ select api.team_person_save(%L, '{"cost_center_id": "%s"}') $$, tests.id('reception'),
  tests.id('center_b')), '22023', 'cost_center_id', 'a cost centre of another firm is refused');
select lives_ok(format($$ select api.team_person_save(%L, '{"cost_center_id": "%s"}') $$, tests.id('reception'),
  tests.id('center_a')), 'the cost centre of the books');
select throws_ok(format($$ select api.team_person_save(%L, '{"name": "Outro Nome"}') $$, tests.id('lawyer_a')),
  '22023', 'name_is_the_account', 'an account''s name is the person''s own');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format($$ select api.team_person_save(%L, '{"bond": "empregado"}') $$, tests.id('reception')),
  'P0002', 'not_found', 'B changes nobody of A');
select is((select count(*)::int from api.team_people()), 1, 'and reads only its own');
select tests.sign_out();

-- ---------- The exit ----------

select tests.sign_in(tests.id('person_a'));
select is((select ends_at from api.team_exit(tests.id('gone_a'), current_setting('tests.today')::date, 'Pediu demissão')),
  greatest((current_setting('tests.today')::date::timestamp at time zone 'America/Sao_Paulo'), now()),
  'an exit today ends the access at once');
select throws_ok(format($$ select * from api.team_exit(%L, %L, 'De novo') $$, tests.id('gone_a'),
  current_setting('tests.today')), '22023', 'already_left', 'one exit per person');
select throws_ok(format($$ select * from api.team_exit(%L, %L, 'Sai') $$, tests.id('person_a'),
  current_setting('tests.today')), '22023', 'use_leave', 'nobody registers their own exit');
select throws_ok(format($$ select * from api.team_exit(%L, %L, '') $$, tests.id('viewer_a'),
  current_setting('tests.today')), '22023', 'reason', 'an exit says why');
select is((select ends_at from api.team_exit(tests.id('lawyer_a'), current_setting('tests.today')::date + 10,
  'Fim do contrato')), ((current_setting('tests.today')::date + 10)::timestamp at time zone 'America/Sao_Paulo'),
  'an exit to come ends the access on its day');
select tests.sign_out();
select ok(exists (select 1 from ops.jobs where kind = 'work.end_access'
                  and key = (select id::text from work.team_people where user_id = tests.id('gone_a'))
                  and run_at = (current_setting('tests.today')::date::timestamp at time zone 'America/Sao_Paulo')),
  'OneJur''s work is queued for the start of the day in Brasília');
select tests.sign_in(tests.id('admin_a'));
select throws_ok(format($$ select * from api.team_exit(%L, %L, 'Venda') $$, tests.id('person_a'),
  current_setting('tests.today')), '42501', 'owner_cannot_leave', 'never the titular''s');
select throws_ok(format($$ select * from api.team_exit(%L, %L, 'Mudou de área') $$, tests.id('admin2_a'),
  current_setting('tests.today')), '42501', 'only_owner_changes_managers', 'a manager''s only by the titular');
select tests.sign_out();

select tests.keep('gone_row', (select id from work.team_people where user_id = tests.id('gone_a')));
select tests.keep('lawyer_row', (select id from work.team_people where user_id = tests.id('lawyer_a')));
select tests.as_worker();
select is(worker.end_access(tests.id('gone_row')), 'ended', 'the day came: OneJur ends the access');
select is(worker.end_access(tests.id('lawyer_row')), 'not_due',
  'an exit to come waits for its day');
select tests.sign_out();
select ok(not exists (select 1 from core.memberships where user_id = tests.id('gone_a')), 'the account is out of A');
select ok(exists (select 1 from core.memberships where user_id = tests.id('lawyer_a')), 'the other is still in');
select ok((select access_ended_at is not null and left_reason = 'Pediu demissão' from work.team_people
           where user_id = tests.id('gone_a')), 'and the Time keeps the person, with the day the access ended');
select ok(exists (select 1 from ops.work_ledger where kind = 'work.team_access_ended' and org_id = tests.id('firm_a')),
  'as OneJur''s work');
-- The net: an exit whose day came with no job for it is enqueued again.
update work.team_people set left_on = current_setting('tests.today')::date - 1 where user_id = tests.id('lawyer_a');
delete from ops.jobs where kind = 'work.end_access';
select tests.as_worker();
select is(worker.reconcile_end_access(), 1, 'the net enqueues the exit whose day came');
select tests.sign_out();

-- An account taken out of the firm stays in the Time, its exit said as such.
select tests.sign_in(tests.id('person_a'));
select lives_ok(format('select api.remove_member(%L)', tests.id('viewer_a')), 'the titular takes a member out');
select tests.sign_out();
select is((select left_kind || ' · ' || (left_on = current_setting('tests.today')::date)::text from work.team_people
           where user_id = tests.id('viewer_a')), 'account_removed · true', 'the Time says the account was taken out');
select tests.member(tests.id('firm_a'), tests.id('viewer_a'), 'atendimento');

-- ---------- The payroll ----------

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 60);
select api.fin_access_set(tests.id('control_a'), 'operate');
select api.fin_access_set(tests.id('viewer_a'), 'view');
select tests.sign_out();
select set_config('tests.month', ((date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date)::text, true);

select tests.sign_in(tests.id('admin_a'));
select is((select count(*)::int from api.payroll_month(current_setting('tests.month')::date)), 0,
  'who does not read the books reads no payroll');
select tests.sign_out();
select tests.sign_in(tests.id('viewer_a'));
select is((select writes from api.payroll_month(current_setting('tests.month')::date)), false,
  'who only reads the books reads the payroll and writes nothing');
select throws_ok(format($$ select api.payroll_read(%L, %L) $$, current_setting('tests.month'), tests.id('payroll_file')),
  '42501', 'not_allowed', 'nor sends a report');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select tests.keep('payroll_read', api.payroll_read(current_setting('tests.month')::date, tests.id('payroll_file')));
select is((select opened and status = 'open' and reading_status = 'waiting'
           from api.payroll_month(current_setting('tests.month')::date)), true,
  'who enters in the books sends the report: the month opens and OneJur reads it');
select tests.sign_out();
select tests.as_worker();
select ok(worker.document_read_done(tests.id('payroll_read'), null, true, null, jsonb_build_object(
  'isPayroll', true, 'month', current_setting('tests.month'), 'note', '',
  'lines', jsonb_build_array(
    jsonb_build_object('name', 'RECEPCAO TESTE SILVA', 'cpf', '52998224725',
      'cents', jsonb_build_object('gross', 300000, 'charges', 90000, 'benefits', 40000, 'net', 260000)),
    jsonb_build_object('name', 'ADVOGADA A', 'cpf', null,
      'cents', jsonb_build_object('gross', 500000, 'charges', 150000, 'benefits', null, 'net', 420000)),
    jsonb_build_object('name', 'Pessoa Desconhecida Teste', 'cpf', null,
      'cents', jsonb_build_object('gross', 200000, 'charges', 60000, 'benefits', 20000, 'net', 180000))))),
  'the reading is done');
select tests.sign_out();
select tests.sign_in(tests.id('control_a'));
select is((select lines || '/' || unmatched || '/' || missing_values from api.payroll_month(current_setting('tests.month')::date)),
  '3/1/1', 'the report became the month''s lines: one asks whose it is, one misses a value');
select is((select person_id from api.payroll_lines(current_setting('tests.month')::date) where report_name = 'RECEPCAO TESTE SILVA'),
  tests.id('reception'), 'a line is matched to the Time by the CPF');
select is((select person_id from api.payroll_lines(current_setting('tests.month')::date) where report_name = 'ADVOGADA A'),
  (select id from work.team_people where user_id = tests.id('lawyer_a')), 'else by the whole name');
select is((select read_fields from api.payroll_lines(current_setting('tests.month')::date) where report_name = 'ADVOGADA A'),
  array['gross', 'charges', 'net'], 'each value read is marked so, the one not read is none');
select ok(exists (select 1 from api.my_attention() where kind = 'work.payroll_open'),
  'the month that ended still open waits for who enters in the books');
select throws_ok(format($$ select * from api.payroll_close(%L, %L, %L, '{"net": "Salário", "charges": "Encargos", "benefits": "Benefícios"}', 'folha-v1') $$,
  current_setting('tests.month'), current_setting('tests.today'), current_setting('tests.today')), '22023', 'unmatched',
  'a month closes only when every line is the Time''s or set aside');
select tests.keep('included', api.payroll_line_save((select id from api.payroll_lines(current_setting('tests.month')::date)
  where report_name = 'Pessoa Desconhecida Teste'), '{"include": "estagiario"}'));
select is((select bond from work.team_people where id = tests.id('included')), 'estagiario',
  'a name the Time does not have is included in it, with no account');
select throws_ok(format($$ select * from api.payroll_close(%L, %L, %L, '{"net": "Salário", "charges": "Encargos", "benefits": "Benefícios"}', 'folha-v1') $$,
  current_setting('tests.month'), current_setting('tests.today'), current_setting('tests.today')), '22023', 'values_missing',
  'and every value is there');
select lives_ok(format($$ select api.payroll_line_save(%L, '{"benefits_cents": 30000}') $$,
  (select id from api.payroll_lines(current_setting('tests.month')::date) where report_name = 'ADVOGADA A')),
  'a value typed');
select tests.sign_out();
select tests.sign_in(tests.id('viewer_a'));
select is((select count(*)::int from api.my_attention() where kind = 'work.payroll_open'), 0,
  'who only reads the books is not asked to close it');
select throws_ok(format($$ select api.payroll_line_save(%L, '{"net_cents": 1}') $$,
  (select id from work.payroll_lines limit 1)), '42501', 'not_allowed', 'nor changes a line');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.payroll_lines(current_setting('tests.month')::date)), 0,
  'B reads none of A''s lines');
select tests.sign_out();

-- ---------- The closing ----------

select tests.sign_in(tests.id('control_a'));
select set_config('tests.pay_on', (date_trunc('month', current_setting('tests.today')::date)::date + 4)::text, true);
select set_config('tests.guides_on', (date_trunc('month', current_setting('tests.today')::date)::date + 19)::text, true);
select is((select bills || '/' || total_cents from api.payroll_close(current_setting('tests.month')::date,
  current_setting('tests.pay_on')::date, current_setting('tests.guides_on')::date,
  '{"net": "Salário líquido", "charges": "Encargos e retenções da folha", "benefits": "Benefícios da folha"}',
  'folha-v1')), '7/1390000', 'the month closes: three nets, and by cost centre the charges and the benefits');
select tests.sign_out();
select is((select count(*)::int from fin.bills b join fin.categories c on c.id = b.category_id
           where b.org_id = tests.id('firm_a') and b.source = 'payroll' and b.by_one and b.direction = 'pay'
             and c.code = 'despesa.pessoal' and b.competence_on = current_setting('tests.month')::date), 7,
  'the bills are the books'', in "Salários e encargos", of the month');
select is((select due_on::text from fin.bills where org_id = tests.id('firm_a') and origin_key like 'payroll:%:net:%'
           and counterparty = 'Recepção Teste Silva'), current_setting('tests.pay_on'),
  'each net on the day of pay');
select is((select cents from fin.bills where org_id = tests.id('firm_a') and origin_key like 'payroll:%:charges:%'
           and cost_center_id = tests.id('center_a')), 130000::bigint,
  'the charges with what was withheld, by cost centre');
select is((select due_on::text from fin.bills where org_id = tests.id('firm_a') and origin_key like 'payroll:%:charges:%'
           and cost_center_id = tests.id('center_a')), current_setting('tests.guides_on'), 'on the 20th');
select ok(not exists (select 1 from ops.attention where kind = 'work.payroll_open' and org_id = tests.id('firm_a')),
  'the closed month waits for nobody');
select tests.sign_in(tests.id('control_a'));
select throws_ok(format($$ select api.payroll_line_save(%L, '{"net_cents": 1}') $$,
  (select id from api.payroll_lines(current_setting('tests.month')::date) limit 1)), '22023', 'month_closed',
  'a closed month does not change');
select throws_ok(format($$ select api.payroll_read(%L, %L) $$, current_setting('tests.month'), tests.id('payroll_file_2')),
  '22023', 'month_closed', 'nor takes another report');
select throws_ok(format($$ select api.payroll_read(%L, %L) $$,
  (current_setting('tests.month')::date - interval '1 month')::date, tests.id('payroll_file')),
  '22023', 'file_of_another_month', 'a report is one month''s');
select tests.sign_out();
select ok(exists (select 1 from ops.work_ledger where kind = 'work.payroll_bills' and assisted
                  and org_id = tests.id('firm_a')), 'the bills count as OneJur''s work a person approved');
select is((select count(*)::int from ops.audit_events where action in ('work.payroll_read', 'work.payroll_closed')
           and org_id = tests.id('firm_a')), 2, 'the reading and the closing on the trail');

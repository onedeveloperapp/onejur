-- The papers a firm sends for an area's script (docs/PLANO.md F1; parity ID-036), with two firms: who manages the firm
-- sends up to three of its own files of purpose area_script and OneJur writes the script again; nobody else, never a
-- file of another firm or of another purpose, never a fourth; the step and the worker read them; once the script is
-- written they are taken back at once, a failure keeping them; on the record with how many; nothing across firms.
select plan(17);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

select tests.sign_in(tests.id('person_a'));
select api.save_operation('{"states": ["GO"], "channels": ["indicacao"], "hours_from": "08:00", "hours_to": "18:00"}'::jsonb,
  '[{"law_area": "consumidor"}]'::jsonb);
select tests.sign_out();
select tests.keep('area', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'consumidor'));

create function pg_temp.file(p_firm uuid, p_purpose text default 'area_script', p_mime text default 'application/pdf')
returns uuid language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'peticao.pdf', p_mime,
    1000, repeat('a', 64), 'stored', now(), now());
  return v;
end
$$;
select tests.keep('p1', pg_temp.file(tests.id('firm_a')));
select tests.keep('p2', pg_temp.file(tests.id('firm_a'), 'area_script',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
select tests.keep('p3', pg_temp.file(tests.id('firm_a')));
select tests.keep('p4', pg_temp.file(tests.id('firm_a')));
select tests.keep('other_purpose', pg_temp.file(tests.id('firm_a'), 'reading'));
select tests.keep('of_b', pg_temp.file(tests.id('firm_b')));

-- ---------- Who sends ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.add_area_script_papers(%L, array[%L]::uuid[])', tests.id('area'), tests.id('p1')),
  '42501', 'not_allowed', 'who does not manage the firm sends no paper');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.add_area_script_papers(%L, array[%L]::uuid[])', tests.id('area'), tests.id('of_b')),
  'P0002', 'area_not_found', 'nor for another firm''s area');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.add_area_script_papers(%L, array[%L]::uuid[])', tests.id('area'), tests.id('of_b')),
  'P0002', 'file_not_found', 'a file of another firm is none');
select throws_ok(format('select api.add_area_script_papers(%L, array[%L]::uuid[])', tests.id('area'),
  tests.id('other_purpose')), 'P0002', 'file_not_found', 'nor one sent for another purpose');
select throws_ok(format('select api.add_area_script_papers(%L, array[%L, %L, %L, %L]::uuid[])', tests.id('area'),
  tests.id('p1'), tests.id('p2'), tests.id('p3'), tests.id('p4')), '22023', 'papers_invalid', 'four at once are too many');
select is(api.add_area_script_papers(tests.id('area'), array[tests.id('p1'), tests.id('p2')]), 'asked',
  'two papers sent, OneJur is asked to write');
select throws_ok(format('select api.add_area_script_papers(%L, array[%L, %L]::uuid[])', tests.id('area'),
  tests.id('p3'), tests.id('p4')), '22023', 'papers_too_many', 'and a fourth for the area is refused');
select is(api.add_area_script_papers(tests.id('area'), array[tests.id('p1'), tests.id('p3')]), 'asked',
  'a paper already there is not counted twice');
select is((select jsonb_array_length(papers) from api.area_scripts_view() where area_id = tests.id('area')), 3,
  'the step reads the three papers');
select tests.sign_out();

select is((select status from core.area_script_writings where area_id = tests.id('area')), 'waiting',
  'the writing waits');
select is((select count(*)::int from ops.jobs where kind = 'core.area_script' and key = tests.id('area')::text), 1,
  'with its job');
select is(
  (select count(*)::int from ops.audit_events where action = 'core.area_script_papers_added'
     and org_id = tests.id('firm_a')), 2,
  'each sending is on the record');
select ok(
  (select bool_and(not (metadata ? 'name')) from ops.audit_events where action = 'core.area_script_papers_added'),
  'with how many, never a name');

-- ---------- The worker ----------

select tests.as_worker();
select is(jsonb_array_length(worker.area_script_target(tests.id('area')) -> 'papers'), 3,
  'the worker reads the papers with where their bytes are');
select is(worker.area_script_done(tests.id('area'), null, false, 'failed', null), 'failed', 'a writing fails');
select tests.sign_out();
select is((select count(*)::int from core.area_script_papers where area_id = tests.id('area')), 3,
  'and the papers stay for the next try');

select tests.sign_in(tests.id('person_a'));
select api.ask_area_script(tests.id('area'), null);
select tests.sign_out();
select tests.as_worker();
select worker.area_script_done(tests.id('area'), null, true, null, $json${
  "tipos": [{"chave": "cobranca_indevida", "nome": "Cobrança indevida",
             "documentos": [{"chave": "documento_foto", "nome": "Documento com foto", "tipo": "identity", "por": "pessoa",
                             "essencial": true}],
             "pecas": ["Petição inicial"]}],
  "perguntas": [{"chave": "contratou", "texto": "Você contratou o serviço que está sendo cobrado?", "tipos": [],
                 "opcoes": [{"chave": "nao", "texto": "Não", "criterio": "segue"},
                            {"chave": "sim", "texto": "Sim", "criterio": "nao_atendemos"}]}],
  "etapas": [{"chave": "conciliacao", "nome": "Audiência de conciliação", "fase": "processo"}],
  "tarefas": [], "honorarios": "", "duvidas": "",
  "recusa": "Agradecemos o contato. Este caso não é dos que o escritório atende.",
  "tribunais": [{"tribunal": "TJGO", "sistema": "Projudi"}], "sensiveis": []
}$json$::jsonb);
select tests.sign_out();
select is(
  (select count(*)::int from docs.files where id in (tests.id('p1'), tests.id('p2'), tests.id('p3'))
     and take_back_at <= now()), 3,
  'the script written, the papers are taken back at once');

select * from finish();

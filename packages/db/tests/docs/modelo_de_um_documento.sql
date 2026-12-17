-- A model made from a document of the firm (docs/PLANO.md F5; parity IA-055), with two firms: a sócio or an advogado
-- asks it of a file sent for that purpose, never the controladoria nor of another firm's file; the reading starts its
-- job and the expiry's; the text read forgets the file and enqueues the marking; a refusal, a round of questions, the
-- answers and the marking again; a model with nothing to look at is saved by OneJur where the firm lets it, prepared,
-- the default only where the firm has none; one held waits with why and a person saves it; the line of attention and
-- the bell follow the request; a request is set aside or forgotten at its instant; nothing crosses firms.
select plan(30);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'controladoria');

create function pg_temp.file(p_firm uuid, p_mime text default 'application/pdf', p_purpose text default 'model_source')
returns uuid language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at,
    pages, take_back_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'documento', p_mime,
    1000, repeat('a', 64), 'stored', now(), now(), 2, now() + interval '1 day');
  return v;
end
$$;

create function pg_temp.proposal(p_name text) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'proposal', 'body', 'PROCURAÇÃO' || chr(10) || chr(10) || 'OUTORGANTE: [[OUTORGANTE]].',
    'checks', '[]'::jsonb, 'save', true, 'reason', null, 'office', '{"cnpj": "11222333000181"}'::jsonb,
    'proposal', jsonb_build_object('name', p_name, 'document', 'procuracao', 'proceedingKind', null, 'pieceKind', null,
      'problem', null, 'changes', '[]'::jsonb, 'people', '[]'::jsonb, 'notes', '[]'::jsonb, 'firmParagraphs', '[]'::jsonb,
      'firm', null))
$$;

select tests.keep('file_a', pg_temp.file(tests.id('firm_a')));
select tests.keep('file_b', pg_temp.file(tests.id('firm_b')));
select tests.keep('file_reading', pg_temp.file(tests.id('firm_a'), 'application/pdf', 'reading'));
select tests.keep('file_word', pg_temp.file(tests.id('firm_a'),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
select tests.keep('file_receipt', pg_temp.file(tests.id('firm_a')));

select tests.sign_in(tests.id('person_c'));
select throws_ok(format('select api.model_import_request(%L, null, null)', tests.id('file_a')), '42501', 'not_allowed',
  'the controladoria does not ask for one');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.model_import_request(%L, null, null)', tests.id('file_b')), 'P0002',
  'file_not_found', 'never of another firm''s file');
select throws_ok(format('select api.model_import_request(%L, null, null)', tests.id('file_reading')), 'P0002',
  'file_not_found',
  'only a file sent for a model');
select tests.keep('r1', api.model_import_request(tests.id('file_a'), 'procuracao', null));
select results_eq(format($$ select status, source, expected, requested_by from docs.model_imports where id = %L $$,
  tests.id('r1')), $$ values ('reading', 'pdf', 'procuracao', tests.id('person_a')) $$,
  'a sócio asks for one, reading its PDF');
select is(api.model_import_request(tests.id('file_a'), 'procuracao', null), tests.id('r1'),
  'the same file answers the same request');
select tests.sign_out();
select is((select array_agg(kind order by kind) from ops.jobs where key = tests.id('r1')::text),
  array['docs.model_import_expire', 'docs.model_import_transcribe'], 'the reading and the expiry are enqueued');
select is((select take_back_at from docs.files where id = tests.id('file_a')), null, 'the file is no longer taken back');

-- The platform's AI not set up: the reading waits for it, and the panel says since when.
select tests.sign_in(tests.id('person_a'));
select is(api.model_imports() -> 0 -> 'platform_wait_since', 'null'::jsonb, 'a request being read waits for nothing');
select tests.sign_out();
update ops.jobs set last_error_code = 'provider_missing'
where kind = 'docs.model_import_transcribe' and key = tests.id('r1')::text;
insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, error_code, worker, started_at)
select j.id, j.kind, j.lane, j.org_id, j.key, 0, 'deferred', 'provider_missing', 'teste', now()
from ops.jobs j where j.kind = 'docs.model_import_transcribe' and j.key = tests.id('r1')::text;
select tests.sign_in(tests.id('person_a'));
select ok(api.model_imports() -> 0 ->> 'platform_wait_since' is not null,
  'one waiting for the platform''s AI says since when, the request still being read');
select tests.sign_out();
update ops.jobs set last_error_code = null
where kind = 'docs.model_import_transcribe' and key = tests.id('r1')::text;

select is(worker.model_import_read(tests.id('r1'), '["PROCURAÇÃO", "OUTORGANTE: Joana Exemplo."]'::jsonb, null),
  'marking', 'the text read');
select ok(not exists (select 1 from docs.files where id = tests.id('file_a')), 'and the file forgotten');
select ok(exists (select 1 from ops.jobs where kind = 'docs.model_import_mark' and key = tests.id('r1')::text),
  'the marking enqueued');

select is(worker.model_import_marked(tests.id('r1'), jsonb_build_object('kind', 'asking',
  'questions', '[{"question": "Os advogados mudam de um caso para outro?", "why": "O documento os nomeia."}]'::jsonb)),
  'asking', 'a round of questions');
select is((select count(*)::int from ops.attention where kind = 'docs.model_import_waits'
           and subject_id = tests.id('r1')::text and for_user = tests.id('person_a')), 1,
  'a line waits for who asked');
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_a')
           and message_key = 'biblioteca.bell_model_asking'), 1, 'and the bell rings for them');

select tests.sign_in(tests.id('person_a'));
select api.model_import_answer(tests.id('r1'), array['Não, são sempre os mesmos.']);
select is((select rounds -> 0 -> 'answers' from docs.model_imports where id = tests.id('r1')),
  '["Não, são sempre os mesmos."]'::jsonb, 'the answers go with the round');
select is((select status from docs.model_imports where id = tests.id('r1')), 'marking', 'and the marking runs again');
select tests.sign_out();

select is(worker.model_import_marked(tests.id('r1'), pg_temp.proposal('Procuração do escritório')), 'saved',
  'nothing to look at: OneJur saves it by itself');
select results_eq(format($$ select m.document, m.prepared, m.is_default from docs.models m
  join docs.model_imports i on i.model_id = m.id where i.id = %L $$, tests.id('r1')),
  $$ values ('procuracao', true, true) $$, 'prepared, the default where the firm had none');
select is((select count(*)::int from ops.attention where kind = 'docs.model_import_waits'
           and subject_id = tests.id('r1')::text), 0, 'the line closes');
select results_eq(format($$ select cnpj, read -> 'fields' from core.firm_profile where org_id = %L $$, tests.id('firm_a')),
  $$ values ('11222333000181', '["cnpj"]'::jsonb) $$, 'what the document says of the firm fills its record, as read');

insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'model_from_document', 'approval');
select tests.sign_in(tests.id('person_a'));
select tests.keep('r2', api.model_import_request(tests.id('file_word'), null, null));
select tests.sign_out();
select worker.model_import_read(tests.id('r2'), '["PROCURAÇÃO"]'::jsonb, null);
select is(worker.model_import_marked(tests.id('r2'), pg_temp.proposal('Procuração nova')), 'ready',
  'where the firm said a person decides, it waits');
select results_eq(format($$ select source, held from docs.model_imports where id = %L $$, tests.id('r2')),
  $$ values ('docx', 'autonomy') $$, 'saying why');
select tests.sign_in(tests.id('person_a'));
select tests.keep('m2', api.model_import_save(tests.id('r2'), 'Procuração revista', false));
select results_eq(format($$ select name, prepared, is_default, created_by from docs.models where id = %L $$,
  tests.id('m2')), $$ values ('Procuração revista', true, false, tests.id('person_a')) $$,
  'a sócio saves it under the name they give');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select tests.keep('r3', api.model_import_request(tests.id('file_receipt'), 'contrato', null));
select tests.sign_out();
select worker.model_import_read(tests.id('r3'), '["RECIBO"]'::jsonb, null);
select is(worker.model_import_marked(tests.id('r3'), '{"kind": "refused", "refusal": {"code": "other_document",
  "found": "outro", "what": "um recibo", "missing": []}}'::jsonb), 'refused', 'another document is refused');
select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.model_imports()), 3, 'the firm reads its requests');
select api.model_import_dismiss(tests.id('r3'));
select ok(not exists (select 1 from docs.model_imports where id = tests.id('r3')), 'one is set aside');
select tests.sign_out();

update docs.model_imports set expires_at = now() - interval '1 minute' where id = tests.id('r2');
select is(worker.model_import_expire(tests.id('r2')), 'forgotten', 'a request is forgotten at its instant');
select ok(exists (select 1 from docs.models where id = tests.id('m2')), 'the model it saved stays');

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.model_imports()), 0, 'another firm reads none of them');
select tests.sign_out();

-- A sócio or an advogado asks OneJur to make a model of a document the firm already uses (parity IA-055), at aal2 and
-- never in a support visit: a Word document or a PDF of the firm's, sent for that purpose, of at most model_import_pages
-- pages; what the firm sent it as, when it said; the module chosen, when the firm has it. At most model_imports_per_day
-- a day of Brasília per firm. The reading starts on the background lane, and the request is forgotten after 7 days.
create or replace function api.model_import_request(p_file uuid, p_expected text, p_module text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  per_day int := coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'model_imports_per_day'), 20);
  most_pages int := coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'model_import_pages'), 30);
  f docs.files;
  v_expected text := nullif(btrim(coalesce(p_expected, '')), '');
  v_module text := nullif(btrim(coalesce(p_module, '')), '');
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_expected is not null and v_expected not in ('peticao', 'peca_processo', 'procuracao', 'contrato',
                                                   'declaracao_residencia', 'declaracao_hipossuficiencia') then
    raise exception 'model_document' using errcode = '22023';
  end if;
  if v_module is not null and not exists (
    select 1 from core.firm_modules fm where fm.org_id = firm and fm.module_key = v_module
  ) then
    v_module := null;
  end if;
  select * into f from docs.files x where x.id = p_file and x.org_id = firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'model_source' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  if f.state = 'stored' and f.mime not in ('application/pdf',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document') then
    raise exception 'model_import_type' using errcode = '22023';
  end if;
  if f.state = 'stored' and coalesce(f.pages, 0) > most_pages then
    raise exception 'model_import_pages' using errcode = '22023';
  end if;
  select m.id into v_id from docs.model_imports m where m.file_id = f.id and m.org_id = firm;
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from docs.model_imports m
      where m.org_id = firm and m.created_at >= private.brasilia_start(private.brasilia_today())) >= per_day then
    raise exception 'model_import_limit' using errcode = '54000';
  end if;
  insert into docs.model_imports (org_id, file_id, source, expected, module_key, requested_by)
  values (firm, f.id, case when f.mime = 'application/pdf' or f.name ~* '\.pdf$' then 'pdf' else 'docx' end, v_expected,
          v_module, auth.uid())
  returning id into v_id;
  -- Named now, the file is no longer taken back: it is forgotten once read.
  update docs.files set take_back_at = null where id = f.id;
  perform private.enqueue('docs.model_import_transcribe', v_id::text, firm, '{}'::jsonb, now());
  perform private.enqueue('docs.model_import_expire', v_id::text, firm, '{}'::jsonb, now() + interval '7 days');
  perform private.record_audit('docs.model_import_asked', firm, 'model_import', v_id::text,
    jsonb_strip_nulls(jsonb_build_object('expected', v_expected, 'module', v_module)));
  return v_id;
end
$$;

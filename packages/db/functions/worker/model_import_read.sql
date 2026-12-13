-- The text of a request's document read (parity IA-055): its paragraphs, and the marking enqueued; or why it could not
-- be read. Either way the file is forgotten: what the firm sent is never kept past its reading. Only a request still
-- reading is written.
create or replace function worker.model_import_read(p_id uuid, p_paragraphs jsonb, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m docs.model_imports;
begin
  select * into m from docs.model_imports x where x.id = p_id for update;
  if not found or m.status <> 'reading' then
    return 'nothing';
  end if;
  update docs.model_imports
  set status = case when p_failure is null then 'marking' else 'failed' end,
      paragraphs = case when p_failure is null then p_paragraphs end,
      failure = p_failure, file_id = null, updated_at = now()
  where id = p_id;
  if m.file_id is not null then
    perform private.file_forget(m.file_id);
  end if;
  if p_failure is null then
    perform private.enqueue('docs.model_import_mark', p_id::text, m.org_id, '{}'::jsonb, now());
  else
    perform private.model_import_told(p_id);
  end if;
  return case when p_failure is null then 'marking' else 'failed' end;
end
$$;

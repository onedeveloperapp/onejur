-- A request for a model is forgotten 7 days after it was made (parity IA-055), with its file and its line of attention;
-- a model it saved stays. One not yet due waits for its instant.
create or replace function worker.model_import_expire(p_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m docs.model_imports;
begin
  select * into m from docs.model_imports x where x.id = p_id for update;
  if not found then
    return 'nothing';
  end if;
  if m.expires_at > now() then
    perform private.enqueue('docs.model_import_expire', m.id::text, m.org_id, '{}'::jsonb, m.expires_at);
    return 'not_due';
  end if;
  delete from docs.model_imports where id = m.id;
  if m.file_id is not null then
    perform private.file_forget(m.file_id);
  end if;
  perform private.attention_close('docs.model_import_waits', m.org_id, 'model_import', m.id::text);
  return 'forgotten';
end
$$;

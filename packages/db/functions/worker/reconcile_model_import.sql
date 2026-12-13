-- docs.model_import_transcribe and docs.model_import_mark are due for every request still reading or marking that has
-- no job of its step (E: the hourly net); a request in one of them for more than a day is given up, and said so.
create or replace function worker.reconcile_model_import() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
  lost uuid;
begin
  for lost in
    update docs.model_imports m set status = 'failed', failure = 'gave_up', updated_at = now()
    where m.status in ('reading', 'marking') and m.updated_at < now() - interval '1 day'
      and not exists (select 1 from ops.jobs j where j.kind in ('docs.model_import_transcribe', 'docs.model_import_mark')
                      and j.key = m.id::text)
    returning m.id
  loop
    perform private.model_import_told(lost);
  end loop;
  select count(private.enqueue(case m.status when 'reading' then 'docs.model_import_transcribe'
                                             else 'docs.model_import_mark' end, m.id::text, m.org_id, '{}'::jsonb))::int
  into v
  from docs.model_imports m
  where m.status in ('reading', 'marking')
    and not exists (select 1 from ops.jobs j
                    where j.kind = case m.status when 'reading' then 'docs.model_import_transcribe'
                                                 else 'docs.model_import_mark' end
                      and j.key = m.id::text);
  return v;
end
$$;

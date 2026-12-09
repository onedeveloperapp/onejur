-- The person's browser says the bytes reached the upload address: the worker measures them now (docs.file_measure,
-- on the core lane). The file keeps when it was finished, so the hourly net asks the measure again if its job was
-- lost (worker.reconcile_file_measure). Only the person who reserved it, in their own firm, never in a visit. Answers the file's state:
-- `measuring` while the measure is due, `stored` or `rejected` once it was done (a second call changes nothing).
create or replace function api.file_finish(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  select * into f from docs.files x
  where x.id = p_file and x.org_id = private.firm() and x.uploaded_by = auth.uid()
  for update;
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state <> 'reserved' then
    return f.state;
  end if;
  if f.reserved_until <= now() then
    raise exception 'reservation_expired' using errcode = '22023';
  end if;
  update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
  perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
  return 'measuring';
end
$$;

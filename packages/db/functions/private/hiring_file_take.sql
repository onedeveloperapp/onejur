-- A résumé a candidacy takes (parity TR-068, TR-070): a file of the firm, of the purpose hiring, that no candidate names,
-- sent by `p_by` (a person of the firm) or by the public page (none), its bytes arrived (a reservation not expired,
-- which is measured now, or a file kept); a rejected one never. Answers the file's id; refuses with file_invalid.
create or replace function private.hiring_file_take(p_org uuid, p_file uuid, p_by uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  select * into f from docs.files x
  where x.id = p_file and x.org_id = p_org and x.purpose = 'hiring' and x.uploaded_by is not distinct from p_by
  for update;
  if not found or f.state = 'rejected' or (f.state = 'reserved' and f.reserved_until <= now())
     or exists (select 1 from work.candidates c where c.resume_file_id = f.id) then
    raise exception 'file_invalid' using errcode = '22023';
  end if;
  if f.state = 'reserved' then
    update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
    perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
  end if;
  return f.id;
end
$$;

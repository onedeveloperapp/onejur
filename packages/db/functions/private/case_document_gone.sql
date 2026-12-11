-- A document of a case that left (its reservation expired, or its file was removed): the need it answered goes back
-- to what its other documents say, and the case's state is computed again.
create or replace function private.case_document_gone() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.need_id is not null then
    perform private.need_sync(old.need_id);
  end if;
  if exists (select 1 from cases.cases c where c.id = old.case_id) then
    perform private.enqueue('cases.state', old.case_id::text, old.org_id);
  end if;
  return null;
end
$$;

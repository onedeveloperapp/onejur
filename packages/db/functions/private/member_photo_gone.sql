-- A person who leaves the firm takes their photo with them (parity ID-039). Skipped when the firm is going: its files go
-- with it. The instant is written here and the hourly check asks the job (worker.reconcile_take_back_upload): whoever
-- just left is of no firm, and asks no work for one.
create or replace function private.member_photo_gone() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if old.photo_file_id is not null and exists (select 1 from core.firms f where f.id = old.org_id) then
    update docs.files set take_back_at = now() where id = old.photo_file_id and state = 'stored';
  end if;
  return null;
end
$$;

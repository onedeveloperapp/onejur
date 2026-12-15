-- The written procedure goes back at once (parity TR-033: "o arquivo volta na hora"): once its reading is done or failed,
-- the panel that sent it forgets the file (its row, then its bytes), and the reading with it. A file still being read
-- is kept for its reading; one never read is taken back by its purpose a day after its reservation. Returns whether it
-- was forgotten now.
create or replace function api.pop_file_forget(p_file uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.pop_writer();
begin
  if not exists (select 1 from docs.files f where f.id = p_file and f.org_id = firm and f.purpose = 'reading')
     or not exists (select 1 from ai.document_reads r where r.file_id = p_file and r.org_id = firm and r.reading = 'pop')
     or exists (select 1 from ai.document_reads r where r.file_id = p_file and r.status = 'waiting') then
    return false;
  end if;
  return private.file_forget(p_file);
end
$$;

-- The papers an area's writing read go once the script is written (parity ID-036): their rows now, their files taken
-- back at once (docs.take_back_upload), as a paper of any purpose nobody keeps.
create or replace function private.area_script_papers_gone(p_area uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p record;
begin
  for p in delete from core.area_script_papers x where x.area_id = p_area returning x.file_id, x.org_id loop
    update docs.files set take_back_at = now() where id = p.file_id and state = 'stored';
    if found then
      perform private.enqueue('docs.take_back_upload', p.file_id::text, p.org_id, '{}'::jsonb, now());
    end if;
  end loop;
end
$$;

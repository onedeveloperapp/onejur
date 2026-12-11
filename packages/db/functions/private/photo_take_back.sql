-- A photo nobody shows any more is taken back at once (docs.take_back_upload): its row first, its bytes after. One
-- still being measured is kept by its measure only for the day its purpose gives (take_back_hours).
create or replace function private.photo_take_back(p_file uuid, p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_file is null then
    return;
  end if;
  update docs.files set take_back_at = now() where id = p_file and state = 'stored';
  if found then
    perform private.enqueue('docs.take_back_upload', p_file::text, p_org, '{}'::jsonb, now());
  end if;
end
$$;

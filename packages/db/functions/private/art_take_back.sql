-- Files OneJur drew that no version keeps any more (parity MK-050): each taken back now, its row first and its bytes
-- after (docs.take_back_upload). A file a version still names is refused there (in_use) and stays.
create or replace function private.art_take_back(p_files uuid[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  for f in
    select * from docs.files x
    where x.id = any (coalesce(p_files, '{}')) and x.purpose = 'content_art' and x.state = 'stored'
    for update
  loop
    update docs.files set take_back_at = now() where id = f.id;
    perform private.enqueue('docs.take_back_upload', f.id::text, f.org_id, '{}'::jsonb, now());
  end loop;
end
$$;

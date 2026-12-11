-- What each purpose of a file takes (rule 4), written once and never over a value the operator changed since; a new
-- limit comes by a migration. The bucket's own limit is the largest purpose's (measure 18): each purpose's is checked
-- when the file is measured.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('upload', true, 31457280,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'], null,
   'Um arquivo que uma pessoa do escritório envia.'),
  ('issued', false, 31457280, array['application/pdf'], null,
   'Um documento que a plataforma emite.'),
  ('reading', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], 24,
   'Um documento que uma pessoa envia para o OneJur ler e preencher um cadastro.')
on conflict (purpose) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('firm-files', 'firm-files', false, (select max(max_bytes) from ref.file_purposes))
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

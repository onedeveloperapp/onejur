-- What each purpose of a file takes (rule 4), written once and never over a value the operator changed since; a new
-- limit comes by a migration. The bucket's own limit is the largest purpose's (measure 18): each purpose's is checked
-- when the file is measured.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('upload', true, 31457280,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'], null,
   'Um arquivo que uma pessoa do escritório envia.'),
  ('issued', false, 31457280, array['application/pdf'], null,
   'Um documento que a plataforma emite.'),
  ('reading', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
   'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 24,
   'Um documento que uma pessoa envia para o OneJur ler e preencher um cadastro.')
on conflict (purpose) do nothing;

-- The firm's logo (parity ID-032): the browser sends it already a PNG that fits 800 by 400; the measure checks it. One
-- not set as the logo within a day is taken back.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, max_width, max_height, description)
values ('brand', true, 2097152, array['image/png'], 24, 800, 400,
  'O logo do escritório, como PNG que cabe em 800 por 400.')
on conflict (purpose) do nothing;

-- The firm's letterhead (parity ID-033): the Word document or the PDF the firm writes on, taken back within a day when
-- it is not the letterhead; and the paper OneJur copied of it, a PDF the worker writes and the letterhead names, at most
-- 1.5 MB because every piece and every paper of the client carries it (ONE's limit, parity ID-033).
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('letterhead', true, 10485760,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 24,
   'O papel timbrado do escritório, em Word ou PDF.'),
  ('letterhead_paper', false, 1572864, array['application/pdf'], null,
   'O papel timbrado que o OneJur copiou do arquivo do escritório.')
on conflict (purpose) do nothing;

-- A person's photo (parity ID-039): a PNG of at most 256 by 256 the browser cut; one not set within a day is taken back.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, max_width, max_height, description)
values ('photo', true, 393216, array['image/png'], 24, 256, 256,
  'A foto de uma pessoa do escritório, como PNG que cabe em 256 por 256.')
on conflict (purpose) do nothing;

-- A document the firm sends to become a model of its library (parity IA-055): a Word document or a PDF of at most
-- 20 MB, forgotten once read; one no request names within a day is taken back.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('model_source', true, 20971520,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 24,
   'Um documento que o escritório manda para virar um modelo da biblioteca.')
on conflict (purpose) do nothing;

-- The petition a lawyer sends ready (2026-12-17): a PDF or a Word document of at most 30 MB, the largest a petition is,
-- made the petition's PDF by OneJur and taken back a day after.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('petition_source', true, 31457280,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 24,
   'A petição que um advogado do escritório manda pronta, em PDF ou Word.')
on conflict (purpose) do nothing;

-- The proofs and documents a lawyer attaches to a lawsuit (2026-12-17): kept while the lawsuit has them, and taken
-- into its filing package after the client's documents.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('lawsuit_attachment', true, 31457280, array['application/pdf', 'image/jpeg', 'image/png'], null,
   'Uma prova ou um documento que um advogado anexa ao processo, em PDF ou foto.')
on conflict (purpose) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('firm-files', 'firm-files', false, (select max(max_bytes) from ref.file_purposes))
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- A paper the firm sends for an area's script (parity ID-036): read for that writing and taken back once it ends, or
-- within three days when nothing used it.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('area_script', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
   'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 72,
   'Um documento do escritório que o OneJur lê para escrever o roteiro de uma área.')
on conflict (purpose) do nothing;

-- The filing package (parity TB-072, TB-079): each file the worker writes of a package, a PDF under the largest limit a
-- court's system takes; and the court's receipt a person sends, a PDF or a photo of it.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('filing_package', false, 31457280, array['application/pdf'], null,
   'Um arquivo do pacote de protocolo que o OneJur monta.'),
  ('filing_receipt', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png'], 24,
   'O recibo do protocolo que o tribunal deu.')
on conflict (purpose) do nothing;

-- The attached signature (.p7s) of a file of a package (parity TB-076), which the worker writes after the lawyer's PSC
-- signed: what a court's system that takes each file signed receives.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('filing_signed', false, 31457280, array['application/pkcs7-mime'], null,
   'A assinatura anexada de um arquivo do pacote de protocolo.')
on conflict (purpose) do nothing;

-- The picture OneJur's browser keeps of the court's summary it held for the lawyer's word (parity TB-092).
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('filing_screen', false, 5242880, array['image/png'], null,
   'A tela de resumo do tribunal que o navegador do OneJur guardou para a confirmação do advogado.')
on conflict (purpose) do nothing;

-- The firm's art OneJur draws of a piece of its Conteúdo (parity MK-050): each slide's JPEG (8 MB at most, what a feed
-- takes), a carousel's PDF for LinkedIn and the ZIP of its JPEGs. Kept while a version of the art names it.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('content_art', false, 41943040, array['image/jpeg', 'application/pdf', 'application/zip'], null,
   'A arte de uma peça do Conteúdo que o OneJur desenhou.')
on conflict (purpose) do nothing;

-- 0046 · os dados do escritorio lidos dos documentos dele · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The firm's data read from the documents it sends (docs/PLANO.md F1; parity ID-023; ONE's 0271; the owner,
-- 2026-11-20: "já deveriam ser capturados, e solicitados em formulário somente na ausência"). A paper of the firm
-- writes where the firm is, its e-mail, its telephone, its CNPJ and its registration at the bar: OneJur reads the
-- letterhead it copied by itself, and any paper a person sends in "Dados do escritório" or in the setup's step, and
-- fills only what the record lacks (private.fill_firm_office), never over what a person gave.
--
--   core.firm_profile.cnpj, phone  the society's CNPJ and the firm's telephone, as its papers write them; the
--                          checkout starts from them while the firm has no billing profile.
--   core.firm_profile.read what OneJur read and wrote there, until a person confirms it or saves the form: the fields
--                          and what they came from (letterhead, document). The line core.office_confirm waits on it.
--   ai.document_reads      takes the reading firm_paper; a paper to be read may be a Word document, read as text.
alter table core.firm_profile
  add column cnpj text,
  add column phone text,
  add column read jsonb,
  add constraint firm_profile_cnpj check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  add constraint firm_profile_phone check (phone is null or phone ~ '^[0-9]{10,11}$'),
  add constraint firm_profile_read check (read is null or jsonb_typeof(read) = 'object');

alter table ai.document_reads
  drop constraint document_reads_reading,
  add constraint document_reads_reading
    check (reading in ('identity', 'address_proof', 'filing_receipt', 'case_cost', 'firm_paper'));

update ref.file_purposes
set mimes = mimes || array['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
where purpose = 'reading'
  and not mimes @> array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

insert into ref.work_kinds (kind, minutes, description) values
  ('core.office_read', 5, 'Leu os dados do escritório num documento dele.');

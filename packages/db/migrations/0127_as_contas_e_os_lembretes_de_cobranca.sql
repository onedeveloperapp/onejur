-- 0127 · as contas e os lembretes de cobranca · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The bills to pay and to receive and the reminders of what the firm agreed with a client (docs/PLANO.md F10; FI-010,
-- FI-023 to FI-040, FI-A03, FI-A08): what 0123 left to the part of the bills.
--
--   fin.firm_settings.reminders_*   the firm's reminders of payment turned on, by who manages the firm account, and
--                                   when (FI-035, FI-040): a typed setting of the books, since no catalog of the kinds
--                                   of notice exists to hold it (msg.notice_kinds of docs/PLANO.md 4.2 was not built
--                                   in F4). Off by default: nothing is sent until who manages says so.
--   fin.bills, fin.firm_settings    the link of payment checked again: 0123 wrote it with a count above 255, which
--                                   PostgreSQL refuses in a regular expression, so any link at all failed its
--                                   constraint; now https with no space, 12 to 308 letters.
--   ai.document_reads               takes the reading finance_document (FI-010, FI-024): a document a person of the
--                                   books sends to fill a bill or an entry, read by the generic reading of F2 with
--                                   what its briefing needs (context: the way of the money, what it fills and the
--                                   categories of the firm's chart that serve, by number; never a person's data).
--   ops.import_batches, import_rows the kind bills (FI-031): the open bills of the system the firm used before, each
--                                   line with the bill it opened.
--   ops.outbound_notices            an index of the steps of a bill's reminders (kind fin.bill_reminder, the subject
--                                   the bill, the occurrence the step): read with each bill of the list.
--   ref.file_purposes               the purpose books (FI-024, FI-032): a document of a bill or an entry, taken back a
--                                   day after its reservation when nothing names it (docs.take_back_upload), and
--                                   opened only by who reads the books (a restrictive policy on docs.files).
alter table fin.firm_settings
  add column reminders_on boolean not null default false,
  add column reminders_by uuid references core.profiles (id) on delete set null,
  add column reminders_at timestamptz,
  add constraint firm_settings_reminders check (reminders_on = false or reminders_at is not null),
  drop constraint firm_settings_pay_link,
  add constraint firm_settings_pay_link check (
    pay_link is null or (pay_link ~ '^https://[^[:space:]]+$' and char_length(pay_link) between 12 and 308));
create index firm_settings_reminders_by on fin.firm_settings (reminders_by);

alter table fin.bills
  drop constraint bills_pay_link,
  add constraint bills_pay_link check (
    pay_link is null or (pay_link ~ '^https://[^[:space:]]+$' and char_length(pay_link) between 12 and 308));

alter table ai.document_reads
  add column context jsonb,
  drop constraint document_reads_reading,
  add constraint document_reads_reading
    check (reading in ('identity', 'address_proof', 'filing_receipt', 'case_cost', 'firm_paper', 'finance_document')),
  add constraint document_reads_context check (
    (context is null or (jsonb_typeof(context) = 'object' and octet_length(context::text) <= 8000))
    and ((reading = 'finance_document') = (context is not null)));

alter table ops.import_batches
  drop constraint import_batches_kind,
  add constraint import_batches_kind check (kind in ('portfolio', 'deadlines', 'bills'));

alter table ops.import_rows
  add column bill_id uuid,
  add constraint import_rows_bill foreign key (bill_id, org_id)
    references fin.bills (id, org_id) on delete set null (bill_id);
create index import_rows_bill on ops.import_rows (bill_id) where bill_id is not null;

create index outbound_notices_bill on ops.outbound_notices (subject_id) where kind = 'fin.bill_reminder';

insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('books', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], 24,
   'O documento de uma conta ou de um lançamento dos livros do escritório.')
on conflict (purpose) do nothing;

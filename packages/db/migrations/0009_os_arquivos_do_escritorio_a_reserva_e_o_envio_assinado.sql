-- 0009 · os arquivos do escritório: a reserva e o envio assinado · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's files (parity CA-055 and CA-056; docs/PLANO.md 4.2 and 4.5). Every file lives in the private bucket
-- `firm-files`, under `org/<firm>/<purpose>/<file>`. Nobody reads or writes the bucket with a session: a person
-- reserves the upload here (the firm, the purpose, the name, the size), the app signs an upload address for the
-- reserved path and the browser sends the bytes straight to it; the worker then measures what arrived (the hash, the
-- size, the type its bytes say, the pages of a PDF) and keeps it or rejects it. A download is an address of one
-- minute the app signs after the person's session read the row. What each purpose takes is data (rule 4).

-- What each purpose of a file takes. `people`: a person of the firm may reserve one (otherwise only the platform's
-- own work does, as an issued document). `take_back_hours`: a stored file of this purpose that nothing names that
-- long after its reservation is taken back (docs.take_back_upload); null, never.
create table ref.file_purposes (
  purpose text primary key,
  people boolean not null default false,
  max_bytes bigint not null,
  mimes text[] not null,
  take_back_hours integer,
  description text not null,
  constraint file_purposes_name check (purpose ~ '^[a-z][a-z0-9_]{1,39}$'),
  constraint file_purposes_bytes check (max_bytes > 0),
  constraint file_purposes_mimes check (cardinality(mimes) > 0),
  constraint file_purposes_take_back check (take_back_hours is null or take_back_hours > 0)
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.file_purposes', 'reference', null, null, null);

-- docs.files had no rows yet: its columns become the reservation's and the measure's. `mime` and `bytes` are what is
-- known of the file: what the person declared while it is reserved, what the worker measured once it is not.
alter table docs.files rename column kind to purpose;
alter table docs.files
  alter column purpose set not null,
  add column name text not null,
  add column state text not null default 'reserved',
  add column reserved_until timestamptz,
  add column measured_at timestamptz,
  add column pages integer,
  add column rejected_reason text,
  add constraint files_purpose foreign key (purpose) references ref.file_purposes (purpose),
  add constraint files_name check (char_length(btrim(name)) between 1 and 200 and name !~ '[[:cntrl:]]'),
  add constraint files_mime check (mime ~ '^[a-z]+/[a-z0-9.+-]+$'),
  add constraint files_path check (path ~ '^org/[0-9a-f-]{36}/[a-z][a-z0-9_]{1,39}/[0-9a-f-]{36}$'),
  add constraint files_state check (state in ('reserved', 'stored', 'rejected')),
  add constraint files_reserved check (state <> 'reserved' or reserved_until is not null),
  add constraint files_measured check ((state = 'reserved') = (measured_at is null)),
  add constraint files_stored check (state <> 'stored' or sha256 is not null),
  add constraint files_rejected check ((state = 'rejected') = (rejected_reason is not null)),
  add constraint files_sha check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  add constraint files_pages check (pages is null or pages > 0);

create index files_org on docs.files (org_id, created_at desc);
-- The reservations still open, for the net that finds one whose expiry job went missing.
create index files_reserved on docs.files (reserved_until) where state = 'reserved';

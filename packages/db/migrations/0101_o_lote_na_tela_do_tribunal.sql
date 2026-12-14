-- 0101 · o lote na tela do tribunal · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The batches a lawyer approved, filed on the court's own screen by OneJur's browser with their sealed login (parity
-- TB-088 to TB-101; docs/PLANO.md F6, pronto 3; the owner of ONE, 2026-11-20, "Three ways to file"). The browser
-- claims a batch under a number, as a submission is claimed: a run that lost its number can do nothing more. The
-- court's code is asked of the lawyer through OneJur, sealed for the browser, read once and gone (custody.batch_codes,
-- 0026). OneJur learns each system's screens by itself at its first filing there, never from a map a person sends:
-- while it learns, a filing stops at the court's own summary, nothing sent, until its lawyer confirms it in OneJur
-- over the picture of that screen; once a filing that followed the path it learned is taken by the court, the path
-- is trusted and the next filings follow it.
--   ref.screen_maps     the path OneJur learned at a system, the platform's data for every firm: each screen by what
--                       tells it apart and what was done there, by the names of the facts and the system's own codes,
--                       never a value typed nor a person. One learning and one trusted per system at most.
--   filing.batches      gains the claim, the court's code asked and what the batch waits for.
--   filing.submissions  gains its own claim, whether it was filed while OneJur learned, the summary held for the
--                       lawyer's word, who confirmed it, the map it followed and the screen a run stopped on.
create table ref.screen_maps (
  id uuid primary key default gen_random_uuid(),
  system_key text not null references ref.screen_systems (key) on update cascade,
  version int not null,
  status text not null default 'learning',
  steps jsonb not null,
  learned_from uuid,
  learned_at timestamptz not null default now(),
  trusted_from uuid,
  trusted_at timestamptz,
  retired_at timestamptz,
  unique (system_key, version),
  constraint screen_maps_status check (status in ('learning', 'trusted', 'retired')),
  constraint screen_maps_steps check (jsonb_typeof(steps) = 'array' and octet_length(steps::text) <= 400000),
  constraint screen_maps_version check (version > 0),
  constraint screen_maps_trusted check ((status = 'trusted') = (trusted_at is not null and retired_at is null)
    or status = 'retired')
);
create unique index screen_maps_one_trusted on ref.screen_maps (system_key) where status = 'trusted';
create unique index screen_maps_one_learning on ref.screen_maps (system_key) where status = 'learning';

alter table filing.batches
  add column claims int not null default 0,
  add column claimed_at timestamptz,
  add column waiting_for text,
  add column code_kind text,
  add column asked_at timestamptz,
  add constraint batches_claims check (claims >= 0),
  add constraint batches_waiting check (waiting_for is null or waiting_for in ('code', 'confirmation')),
  add constraint batches_waiting_status check (waiting_for is null or status = 'waiting'),
  add constraint batches_code_kind check (code_kind is null or code_kind in ('app', 'email'));

alter table filing.submissions
  add column claims int not null default 0,
  add column learning boolean not null default false,
  add column held_at timestamptz,
  add column summary_file_id uuid,
  add column confirmed_by uuid references core.profiles (id) on delete set null,
  add column confirmed_at timestamptz,
  add column map_id uuid references ref.screen_maps (id) on delete set null,
  add column resume jsonb,
  add constraint submissions_claims check (claims >= 0),
  add constraint submissions_resume check (resume is null or (jsonb_typeof(resume) = 'object'
    and octet_length(resume::text) <= 200000)),
  add constraint submissions_summary foreign key (summary_file_id, org_id) references docs.files (id, org_id)
    on delete set null (summary_file_id);
create index submissions_confirmed_by on filing.submissions (confirmed_by);
create index submissions_map on filing.submissions (map_id);
create index submissions_summary_file on filing.submissions (summary_file_id);

insert into ref.work_kinds (kind, minutes, description) values
  ('filing.screen_filed', 15, 'Protocolou um processo na tela do tribunal, com o login do advogado, e guardou o recibo.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.screen_maps', 'reference', null, null, null, null, null, false);

-- A court login OneJur's browser checked as soon as the lawyer gave it (parity TB-088): it signed in and the court took
-- it, or refused it (the custody then ends, the lawyer told).
alter table core.connections
  add column court_checked_at timestamptz,
  add column court_check text,
  add constraint connections_court_check check (court_check is null or court_check in ('verified', 'refused', 'blocked'));

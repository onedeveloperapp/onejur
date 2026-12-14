-- 0104 · o djen vigiado e lido pelo numero · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The DJEN watched and read by a lawsuit's number (parity TB-015, TB-030, TB-086; docs/PLANO.md F6): one look an hour at
-- the public API, a state court at a time, kept thirty days, with what each look saw (whether it answered, in how long,
-- how many came with no text, which system the links point to by kind of lawsuit); a DJEN that stopped answering is
-- told to the firms that read it, after the hours of the setting. A lawsuit already in court is read once by its number,
-- on the lawyer's request, within the months and the monthly ceiling of the setting: what already passed enters
-- resolved, and only the recent puts OneJur to work. A filing whose answer was lost takes the number of the one act of
-- the DJEN that names its court, its claimants, its opponent and its day, never one of two candidates.
--   ops.djen_probes      each look: the court, the day looked at, whether it answered, the time, the counts.
--   lawsuits.lawsuits    gains the state of its history's reading.
--   filing.submissions   gains when the DJEN was last looked at for its lost number.
create table ops.djen_probes (
  id bigint generated always as identity primary key,
  court text not null references ref.courts (acronym),
  day date not null,
  at timestamptz not null default now(),
  ok boolean not null,
  ms int,
  items int,
  without_text int,
  systems jsonb not null default '{}'::jsonb,
  failure text,
  constraint djen_probes_counts check (coalesce(items, 0) >= 0 and coalesce(without_text, 0) >= 0
    and coalesce(ms, 0) >= 0),
  constraint djen_probes_failure check (failure is null or failure ~ '^[a-z_]{2,40}$'),
  constraint djen_probes_systems check (jsonb_typeof(systems) = 'object')
);
create index djen_probes_court on ops.djen_probes (court, at desc);
create index djen_probes_at on ops.djen_probes (at);

alter table lawsuits.lawsuits
  add column history_state text,
  add column history_asked_by uuid references core.profiles (id) on delete set null,
  add column history_asked_at timestamptz,
  add column history_read_at timestamptz,
  add column history_count int,
  add column history_failure text,
  add constraint lawsuits_history check (
    (history_state is null or history_state in ('asked', 'read', 'failed'))
    and (history_failure is null or history_failure ~ '^[a-z_]{2,40}$')
    and coalesce(history_count, 0) >= 0);
create index lawsuits_history_asked_by on lawsuits.lawsuits (history_asked_by);

alter table filing.submissions add column djen_looked_at timestamptz;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ops.djen_probes', 'exempt', null, null, null, null, 'The platform''s own looks at the DJEN, read by its operator.',
   false);

insert into ref.work_kinds (kind, minutes, description) values
  ('filing.number_found', 10, 'Achou no DJEN o número de um protocolo cuja resposta se perdeu.'),
  ('lawsuits.history_read', 20, 'Leu no DJEN o histórico de um processo pelo número.');

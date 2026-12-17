-- 0149 · o_radar_geral · onejur-f12 · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).
--
-- The Radar geral (parity MK-067, MK-068; docs/PLANO.md F12): the public counts of the market where a firm works,
-- read by the worker from their sources (ref.radar_read, lane external) and kept here for every firm to read. Counts
-- only, never a person; a source that could not be read keeps its last numbers.
--   ref.radar_sources     each source's last reading, what came of it, and the instant of its next one (the bar once a
--                         day, after it counts at 00:01; the IBGE once a month).
--   ref.radar_bar_counts  the bar's line of each seccional, of the day it counted.
--   ref.radar_population  the IBGE's estimate of each municipality's resident population, of its latest year.
--   ref.radar_states      each state's lawyers and people, written when a source changes: what the Radar reads.

create table ref.radar_sources (
  source text primary key,
  next_at timestamptz not null default now(),
  read_at timestamptz,
  outcome text,
  constraint radar_sources_source check (source in ('oab', 'ibge')),
  constraint radar_sources_outcome check (outcome is null or outcome ~ '^[a-z0-9_]{1,40}$')
);

create table ref.radar_bar_counts (
  uf text primary key,
  lawyers int not null,
  interns int not null,
  supplementary int not null,
  foreign_consultants int not null,
  total int not null,
  counted_on date not null,
  constraint radar_bar_counts_uf check (uf ~ '^[A-Z]{2}$'),
  constraint radar_bar_counts_counts check (lawyers >= 0 and interns >= 0 and supplementary >= 0
    and foreign_consultants >= 0 and total >= 0)
);

create table ref.radar_population (
  ibge_code int primary key,
  uf text not null,
  municipality text not null,
  population int not null,
  year int not null,
  constraint radar_population_code check (ibge_code between 1000000 and 9999999),
  constraint radar_population_uf check (uf ~ '^[A-Z]{2}$'),
  constraint radar_population_name check (char_length(municipality) between 2 and 120),
  constraint radar_population_count check (population > 0),
  constraint radar_population_year check (year between 2000 and 2100)
);

create table ref.radar_states (
  uf text primary key,
  lawyers int,
  population bigint,
  counted_on date,
  year int,
  written_at timestamptz not null default now(),
  constraint radar_states_uf check (uf ~ '^[A-Z]{2}$'),
  constraint radar_states_counts check ((lawyers is null or lawyers >= 0) and (population is null or population > 0))
);

-- The first reading of each source is due at once.
insert into ref.radar_sources (source) values ('oab'), ('ibge');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.radar_sources', 'reference', null, null, null, null, null, false),
  ('ref.radar_bar_counts', 'reference', null, null, null, null, null, false),
  ('ref.radar_population', 'reference', null, null, null, null, null, false),
  ('ref.radar_states', 'reference', null, null, null, null, null, false);

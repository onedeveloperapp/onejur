-- 0119 · o resumo da noite · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The night's summary on the Hoje (docs/PLANO.md F7; parity TR-002; the canvas of the Hoje, 2026-12-04): any person of
-- the firm asks OneJur what happened since 19h of the last business day; the system counts the numbers and the AI
-- (inicio.resumo_noite, on the interactive lane) writes a few paragraphs around them, never a number it was not given.
-- The text says it may err; a number that could not be read never goes to the model.
--
--   work.night_summaries  one asking of a person: from when, the numbers counted, the paragraphs written, or why not.
create table work.night_summaries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  from_at timestamptz not null,
  asked_at timestamptz not null default now(),
  state text not null default 'asked',
  numbers jsonb,
  paragraphs jsonb,
  run_id uuid,
  failure text,
  written_at timestamptz,
  constraint night_summaries_state check (state in ('asked', 'written', 'failed')),
  constraint night_summaries_written check ((state = 'written') = (paragraphs is not null)
    and (paragraphs is null or jsonb_typeof(paragraphs) = 'array')),
  constraint night_summaries_failure check ((state = 'failed') = (failure is not null)
    and (failure is null or failure ~ '^[a-z_]{2,40}$'))
);
create index night_summaries_person on work.night_summaries (user_id, asked_at desc);
create index night_summaries_org on work.night_summaries (org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('work.night_summaries', 'marks', 'resumo', 'org_id', null, null, null, true);

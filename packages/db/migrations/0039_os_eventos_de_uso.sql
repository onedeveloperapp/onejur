-- 0039 · os_eventos_de_uso · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The platform's usage events (parity OP-035; docs/PLANO.md 4.2, the analytic data): what happens in OneJur, said in a
-- closed vocabulary and with nothing of anyone (rule 7: never an id, a name, a number or a text), written by the
-- command that does the thing (an account, made by the sign-in service, by the trigger that gives it its profile),
-- and folded daily into a summary the operator reads. A raw month
-- leaves whole after 13 months (ref.partitions); the summary has nothing of anyone and stays.
create schema if not exists analytics;

-- The closed vocabulary (its rows in seeds/ref/usage_event_kinds.sql): a new event is a row there, in the phase that
-- writes it.
create table ref.usage_event_kinds (
  kind text primary key,
  description text not null,
  constraint usage_event_kinds_kind check (kind ~ '^[a-z]+[.][a-z_]+$')
);
insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.usage_event_kinds', 'reference', null, null, null);

-- One row per event. Who did it is OneJur or a person (never which); the module, whether it is a test, and where it
-- came from are closed values, the last two null where the event has none.
create table analytics.usage_events (
  id bigint generated always as identity,
  at timestamptz not null default now(),
  kind text not null references ref.usage_event_kinds (kind),
  actor text not null,
  module_key text,
  is_test boolean not null default false,
  source text,
  constraint usage_events_pkey primary key (id, at),
  constraint usage_events_actor check (actor in ('onejur', 'pessoa')),
  constraint usage_events_module check (module_key is null or module_key ~ '^[a-z][a-z0-9_]{1,39}$'),
  constraint usage_events_source check (source is null or source ~ '^[a-z][a-z0-9_]{1,39}$')
) partition by range (at);
create index usage_events_kind on analytics.usage_events (kind, at);

-- The current month and three ahead (UTC); the daily ops.partitions keeps them coming and drops a month past 13
-- (seeds/ref/partitions.sql).
do $$
declare
  v_month timestamp := date_trunc('month', now() at time zone 'UTC');
begin
  while v_month <= date_trunc('month', now() at time zone 'UTC') + interval '3 months' loop
    execute format('create table analytics.%I partition of analytics.usage_events for values from (%L) to (%L)',
      'usage_events_' || to_char(v_month, 'YYYY_MM'),
      v_month at time zone 'UTC', (v_month + interval '1 month') at time zone 'UTC');
    v_month := v_month + interval '1 month';
  end loop;
end
$$;

-- The day's summary, by the day of Brasília: how many of each event, by who did it, the module, test or not, and
-- where it came from ('' where the event has none, so the key is whole).
create table analytics.usage_daily (
  day date not null,
  kind text not null references ref.usage_event_kinds (kind),
  actor text not null,
  module_key text not null default '',
  is_test boolean not null,
  source text not null default '',
  count integer not null,
  folded_at timestamptz not null default now(),
  constraint usage_daily_pkey primary key (day, kind, actor, module_key, is_test, source),
  constraint usage_daily_count check (count > 0)
);
create index usage_daily_kind on analytics.usage_daily (kind);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('analytics.usage_events', 'exempt', null, null, 'Usage events have no firm and are read by the operator alone.'),
  ('analytics.usage_daily', 'exempt', null, null, 'The daily summary of usage events, read by the operator alone.');

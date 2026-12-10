-- 0022 · a trilha de entradas · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The trail of entries (parity OP-022, ID-014; docs/PLANO.md 4.2): every session the sign-in service opens is a row
-- with the person, the session, the address and the browser's agent, and the moment that session passed the second
-- factor is a row of its own, because the service opens a session at aal1 and only raises it after the code. A visit
-- of the support opens no session of the person and is read from ops.support_visits. Append-only and partitioned by
-- month from the first day; a month leaves whole when its term passes (ref.partitions, D10: 12 months recommended,
-- the Marco Civil's least is 6). The person is a bare id, never a key that cascades: the record of an access outlives
-- the account until its term (Lei 12.965/2014, art. 15; LGPD, art. 16, I). Nobody of a firm reads the table: the
-- person reads their own by api.my_access_trail and the operator all by admin.access_events.
create table ops.access_events (
  id bigint generated always as identity,
  user_id uuid not null,
  session_id uuid not null,
  event text not null,
  aal text not null,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now(),
  constraint access_events_pkey primary key (id, created_at),
  constraint access_events_event check (event in ('signin', 'factor')),
  constraint access_events_aal check (aal in ('aal1', 'aal2', 'aal3')),
  constraint access_events_agent check (user_agent is null or char_length(user_agent) <= 512)
) partition by range (created_at);
create index access_events_user on ops.access_events (user_id, created_at desc);
create index access_events_session on ops.access_events (session_id);

-- The current month and three ahead (UTC); the daily ops.partitions keeps them coming.
do $$
declare
  v_month timestamp := date_trunc('month', now() at time zone 'UTC');
begin
  while v_month <= date_trunc('month', now() at time zone 'UTC') + interval '3 months' loop
    execute format('create table ops.%I partition of ops.access_events for values from (%L) to (%L)',
      'access_events_' || to_char(v_month, 'YYYY_MM'),
      v_month at time zone 'UTC', (v_month + interval '1 month') at time zone 'UTC');
    v_month := v_month + interval '1 month';
  end loop;
end
$$;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ops.access_events', 'exempt', null, null, 'The trail of entries has no firm and is read on demand.');

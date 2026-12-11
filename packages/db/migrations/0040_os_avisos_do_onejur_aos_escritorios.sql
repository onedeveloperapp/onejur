-- 0040 · os_avisos_do_onejur_aos_escritorios · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- What OneJur tells every person of every firm (parity OP-027, ID-069; D13): a notice the operator writes, shown at
-- the top of every page of the logged area from its start until it ends, is withdrawn or the person sets it aside.
create table msg.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  level text not null default 'info',
  link text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  withdrawn_by uuid references core.profiles (id) on delete set null,
  withdrawn_at timestamptz,
  constraint announcements_title check (char_length(btrim(title)) between 3 and 80),
  constraint announcements_body check (body is null or char_length(btrim(body)) between 3 and 400),
  constraint announcements_level check (level in ('info', 'warning', 'critical')),
  constraint announcements_link check (link is null or (char_length(link) <= 300 and link ~ '^(/([^/\s][^\s]*)?|https://[^\s]+)$')),
  constraint announcements_ends check (ends_at is null or ends_at > starts_at)
);
create index announcements_live on msg.announcements (starts_at) where withdrawn_at is null;
create index announcements_created_by on msg.announcements (created_by);
create index announcements_withdrawn_by on msg.announcements (withdrawn_by);

-- Who set which aside: once per person, for good.
create table msg.announcement_dismissals (
  announcement_id uuid not null references msg.announcements (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  constraint announcement_dismissals_pkey primary key (announcement_id, user_id)
);
create index announcement_dismissals_user on msg.announcement_dismissals (user_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('msg.announcements', 'reference', null, null, null),
  ('msg.announcement_dismissals', 'exempt', null, null, 'The person''s own click, which the page that made it already shows.');

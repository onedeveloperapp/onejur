-- 0102 · a extensao do advogado · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The lawyer's extension (parity TB-098 to TB-101; docs/PLANO.md F6, pronto 3; the owner of ONE, 2026-11-20, the second
-- of the three ways to file): OneJur fills and sends, in the lawyer's own session of the court, the batch they approved,
-- the same robot as OneJur's browser. The extension is linked to one lawyer by a code OneJur shows them, typed in its
-- panel: the code is kept for ten minutes as its SHA-256 alone, and the extension then holds a token OneJur keeps as its
-- SHA-256 alone. A link ends by the lawyer, a sócio or who manages the firm, a new link, or the lawyer leaving.
--   filing.extension_links  each link: who, the code while linking, the token once linked, the extension's version.
--   filing.screen_plans     a court's screen the extension asked OneJur to read: the structure of the screen (never a
--                           value typed nor a person's data), read by the worker (the AI, or the stand-in court's own
--                           planner outside production), and its answer, read back by the extension's call. Kept a day.
create table filing.extension_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  code_hash text unique,
  code_expires_at timestamptz,
  token_hash text unique,
  label text,
  version text,
  created_at timestamptz not null default now(),
  linked_at timestamptz,
  last_seen_at timestamptz,
  ended_at timestamptz,
  ended_by uuid references core.profiles (id) on delete set null,
  end_reason text,
  unique (id, org_id),
  constraint extension_links_code check (code_hash is null or code_hash ~ '^[0-9a-f]{64}$'),
  constraint extension_links_token check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  constraint extension_links_state check (
    (linked_at is null and token_hash is null) or (linked_at is not null and token_hash is not null and code_hash is null)),
  constraint extension_links_texts check (coalesce(char_length(label), 0) <= 80
    and (version is null or version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$')),
  constraint extension_links_reason check (end_reason is null or end_reason in ('by_lawyer', 'by_firm', 'replaced',
    'left_firm'))
);
create index extension_links_org on filing.extension_links (org_id);
create index extension_links_user on filing.extension_links (user_id) where ended_at is null;
create index extension_links_ended_by on filing.extension_links (ended_by);

create table filing.screen_plans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  submission_id uuid not null,
  claim int not null,
  screen jsonb not null,
  done jsonb not null default '[]'::jsonb,
  path jsonb not null default '[]'::jsonb,
  plan jsonb,
  status text not null default 'waiting',
  failure text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  foreign key (submission_id, org_id) references filing.submissions (id, org_id) on delete cascade,
  constraint screen_plans_status check (status in ('waiting', 'done', 'failed')),
  constraint screen_plans_sizes check (octet_length(screen::text) <= 1000000 and octet_length(done::text) <= 200000
    and octet_length(path::text) <= 200000),
  constraint screen_plans_failure check (failure is null or failure ~ '^[a-z_]{2,40}$')
);
create index screen_plans_submission on filing.screen_plans (submission_id, org_id);
create index screen_plans_org on filing.screen_plans (org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('filing.extension_links', 'marks', 'protocolo', 'org_id', null, null, null, true),
  ('filing.screen_plans', 'exempt', null, 'org_id', null, null,
   'A court''s screen read for the extension''s call, which reads its answer and nothing else; kept a day.', true);

-- 0106 · o valor devido e os caminhos da decisao · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- What a judgment is worth today, and the ways after it (parity TB-067, TB-068; docs/PLANO.md F6): the monthly rates of
-- the IPCA and the Selic, read daily from the Banco Central (BCB SGS 433 and 4390) as the platform's data; a judgment
-- that became final is updated by the IPCA and by the Selic less the IPCA from 30/08/2024 (Lei 14.905/2024, the rule
-- atualizacao-v1), and against what was deposited says the next step: draw it, ask the rest, enforce it with the fine
-- of 10%, or wait the fifteen business days. After a sentence or a judgment of appeal, the ways the rule opens
-- (caminhos-v2), with their costs to the client and the one OneJur recommends; the lawyer decides, at aal2. OneJur
-- never moves money.
--   ref.index_rates     each month's rate of a series, as the Banco Central gave it.
--   lawsuits.amounts    what a lawsuit's judgment is worth now, its deposit and the next step.
--   lawsuits.judgment_paths  the ways after a decision, the recommendation and the lawyer's decision.
create table ref.index_rates (
  series text not null,
  month text not null,
  rate numeric(12, 6) not null,
  read_at timestamptz not null default now(),
  primary key (series, month),
  constraint index_rates_series check (series in ('ipca', 'selic')),
  constraint index_rates_month check (month ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

create table lawsuits.amounts (
  lawsuit_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  principal_cents bigint not null,
  correction_from date not null,
  interest_from date not null,
  until date not null,
  corrected_cents bigint not null,
  interest_cents bigint not null,
  total_cents bigint not null,
  deposited_cents bigint not null default 0,
  short_cents bigint not null default 0,
  fine_cents bigint not null default 0,
  step text not null,
  missing text[] not null default '{}',
  rule text not null,
  computed_at timestamptz not null default now(),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint amounts_step check (step in ('levantamento', 'complementacao', 'cumprimento', 'aguardar')),
  constraint amounts_cents check (principal_cents > 0 and corrected_cents >= 0 and interest_cents >= 0
    and total_cents >= 0 and deposited_cents >= 0 and short_cents >= 0 and fine_cents >= 0)
);
create index amounts_org on lawsuits.amounts (org_id);
create index amounts_case on lawsuits.amounts (case_id, org_id);

create table lawsuits.judgment_paths (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  fact_id uuid not null,
  stage text not null,
  options jsonb not null,
  recommended text,
  decided_option text,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_at timestamptz,
  rule text not null,
  created_at timestamptz not null default now(),
  unique (fact_id),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (fact_id, org_id) references lawsuits.facts (id, org_id) on delete cascade,
  constraint judgment_paths_stage check (stage in ('sentenca', 'acordao')),
  constraint judgment_paths_options check (jsonb_typeof(options) = 'array'),
  constraint judgment_paths_decided check ((decided_option is null) = (decided_at is null))
);
create index judgment_paths_lawsuit on lawsuits.judgment_paths (lawsuit_id, org_id);
create index judgment_paths_case on lawsuits.judgment_paths (case_id, org_id);
create index judgment_paths_decided_by on lawsuits.judgment_paths (decided_by);

insert into ops.sources (source, concurrency) values ('bcb', 1) on conflict (source) do nothing;

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.amount_due', 15, 'Atualizou o valor de uma condenação e disse o próximo passo diante do depósito.'),
  ('lawsuits.judgment_paths', 10, 'Mostrou os caminhos depois de uma decisão, com os custos e o recomendado.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.index_rates', 'reference', null, null, null, null, null, false),
  ('lawsuits.amounts', 'marks', 'processos', 'org_id', 'case_id', 'processos', null, true),
  ('lawsuits.judgment_paths', 'marks', 'processos', 'org_id', 'case_id', 'processos', null, true);

-- 0015 · a equipe e o que o escritorio pode · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The team of F1 and what a firm may (docs/PLANO.md 4.2 and 6, F1; parity ID-016, ID-017, ID-019; D5, D6, D7).
-- The plans are data (rule 4): the operator's courtesy is the one a firm founded by invitation gets until there is a
-- price (D5), with provisional limits until the owner gives the commercial terms (D7). What a firm may is stored when
-- it changes (E6), in core.firm_entitlements: the plan, the limits copied from it, the modules, until when and from
-- where; the billing events, the operator's acts and a change of module write it again, and a limit is read there.
create schema if not exists billing;

create table billing.plans (
  key text primary key,
  name text not null,
  monthly_cents integer,
  on_sale boolean not null default false,
  limits jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint plans_key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  constraint plans_name check (char_length(btrim(name)) between 2 and 60),
  constraint plans_price check (monthly_cents is null or monthly_cents >= 0),
  constraint plans_on_sale check (not on_sale or monthly_cents is not null),
  constraint plans_limits check (jsonb_typeof(limits) = 'object')
);

create table core.firm_entitlements (
  org_id uuid primary key references core.firms (id) on delete cascade,
  plan_key text not null references billing.plans (key),
  source text not null,
  limits jsonb not null default '{}'::jsonb,
  modules text[] not null default '{}',
  valid_until timestamptz,
  grace_until timestamptz,
  updated_at timestamptz not null default now(),
  constraint firm_entitlements_source check (source in ('founding', 'courtesy', 'subscription')),
  constraint firm_entitlements_limits check (jsonb_typeof(limits) = 'object'),
  constraint firm_entitlements_grace check (grace_until is null or (valid_until is not null and grace_until >= valid_until))
);
create index firm_entitlements_plan on core.firm_entitlements (plan_key);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('billing.plans', 'reference', null, null, null),
  ('core.firm_entitlements', 'marks', 'cobranca', 'org_id', null);

-- The courtesy exists before any firm can need it: the seeds (applied after the migrations) keep its name and limits,
-- and a firm founded before this migration gets it now.
insert into billing.plans (key, name, limits) values ('cortesia', 'Cortesia', '{"assentos_max": 10}'::jsonb)
on conflict (key) do nothing;
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb
from core.firms f
on conflict (org_id) do nothing;

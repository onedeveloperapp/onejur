-- 0100 · o resultado de cada processo · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- What each lawsuit came to (docs/PLANO.md F6; parity TB-063 to TB-066, TB-069): each publication triaged as a decision,
-- a payment or a notice is read by the rules (resultado-v1, sentenca-v1, acordo-v1, acordao-v1) into facts of the
-- lawsuit, said as OneJur's, with the court's words beside them; where the firm keeps it for a person, a fact waits to
-- be confirmed. A fact is corrected with why, never deleted. Once every lawsuit of a case was archived for good, OneJur
-- closes the case as the firm lets it (close_case), said as its own and opened again with a click.
create table lawsuits.facts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  publication_id uuid,
  kind text not null,
  result text,
  cents bigint,
  per_claimant boolean not null default false,
  claims jsonb not null default '[]'::jsonb,
  release text,
  words text,
  rule text not null,
  status text not null default 'kept',
  by_platform boolean not null default true,
  confirmed_by uuid references core.profiles (id) on delete set null,
  confirmed_at timestamptz,
  corrected_reason text,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (publication_id, org_id) references lawsuits.publications (id, org_id) on delete set null (publication_id),
  constraint facts_kind check (kind in ('sentenca', 'acordao', 'acordo', 'transito', 'recurso', 'deposito', 'alvara',
    'arquivamento')),
  constraint facts_result check (result is null or result in ('procedente', 'parcial', 'improcedente', 'acordo',
    'provido', 'desprovido', 'nao_conhecido')),
  constraint facts_release check (release is null or release in ('alvara', 'transferencia', 'rpv', 'precatorio')),
  constraint facts_status check (status in ('kept', 'to_confirm', 'corrected')),
  constraint facts_corrected check ((status = 'corrected') = (corrected_reason is not null)),
  constraint facts_texts check (coalesce(char_length(words), 0) <= 400 and coalesce(char_length(corrected_reason), 0) <= 500),
  constraint facts_cents check (coalesce(cents, 1) > 0),
  constraint facts_claims check (jsonb_typeof(claims) = 'array')
);
create index facts_lawsuit on lawsuits.facts (lawsuit_id, org_id);
create index facts_case on lawsuits.facts (case_id, org_id);
create unique index facts_publication_kind on lawsuits.facts (publication_id, kind) where publication_id is not null;
create index facts_confirmed_by on lawsuits.facts (confirmed_by);

alter table lawsuits.publications add column outcome_read_at timestamptz;

alter table cases.cases add column closed_by_platform_at timestamptz;

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.outcome_read', 5, 'Leu o que o tribunal decidiu numa publicação e guardou como fato do processo.'),
  ('cases.closed_by_platform', 2, 'Encerrou um caso cujos processos foram todos arquivados.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.facts', 'marks', 'processos', 'org_id', 'case_id', 'processos', null, true);

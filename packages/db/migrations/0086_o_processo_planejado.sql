-- 0086 · o processo planejado · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The lawsuit a case becomes, planned before its piece is written (parity TB-016; docs/PLANO.md F6, PROC1; the owner of
-- ONE, 2026-10-14: automation first). OneJur plans it by the rule @onejur/rules/processo (decision create_lawsuits):
-- the kind by who claims (a minor and a claim above the ceiling go to the civil court; a family with a minor together),
-- the forum at the claimant's domicile, the state court of its state and its comarca by the court's own table. A
-- person edits it ("Editar processo"); the lawsuit's number comes when it is filed (F6).
--
--   ref.minimum_wages      the minimum wage by the day it is in force, as the act that set it: the small-claims ceiling
--                          (forty of them, the setting small_claims_minimum_wages) is counted from it.
--   ref.comarcas           the comarcas of a state court and the cities each covers, as the court's law writes them,
--                          read from the court's text (TJGO's first); confirmed once a person checked the reading.
--   lawsuits.lawsuits      gains its status (planned, filed, closed), the forum (basis, city, state and the reason of
--                          another forum), the opposing party (name and CPF or CNPJ), the subject, how the family was
--                          planned, what the plan left to check, and whether a person confirmed it. A planned lawsuit has
--                          no number yet.
--   lawsuits.claimants     who claims in it, why they are there, whether they ask priority, what is asked for each one
--                          (in centavos, or none: the judge defines it) and whether they ask free justice.
--   lawsuits.lawyers       the firm's lawyers who sign it.
create table ref.minimum_wages (
  valid_from date primary key,
  cents int not null,
  act text not null,
  constraint minimum_wages_cents check (cents > 0),
  constraint minimum_wages_act check (char_length(btrim(act)) between 3 and 80)
);

create table ref.comarcas (
  court text not null references ref.courts (acronym),
  municipality_key text not null,
  municipality text not null,
  comarca text not null,
  ibge_code int,
  source_url text,
  read_on date,
  confirmed boolean not null default false,
  primary key (court, municipality_key),
  constraint comarcas_names check (char_length(btrim(municipality)) between 2 and 80
    and char_length(btrim(comarca)) between 2 and 80),
  constraint comarcas_key check (municipality_key ~ '^[a-z0-9 -]{2,80}$')
);
create index comarcas_comarca on ref.comarcas (court, comarca);

alter table lawsuits.lawsuits
  alter column cnj drop not null,
  add column status text not null default 'filed',
  add column forum_basis text,
  add column forum_city text,
  add column forum_uf text,
  add column forum_reason text,
  add column opponent_name text,
  add column opponent_doc text,
  add column subject text,
  add column family text,
  add column plan jsonb,
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references core.profiles (id) on delete set null,
  add column updated_at timestamptz not null default now(),
  drop constraint lawsuits_origin,
  add constraint lawsuits_origin check (origin in ('import', 'filing', 'djen', 'plan', 'person')),
  add constraint lawsuits_status check (status in ('planned', 'filed', 'closed')),
  add constraint lawsuits_cnj_filed check (cnj is not null or status = 'planned'),
  add constraint lawsuits_forum check (
    (forum_basis is null or forum_basis in ('domicile', 'event_place', 'defendant_seat', 'other'))
    and (forum_uf is null or forum_uf ~ '^[A-Z]{2}$')
    and coalesce(char_length(forum_city), 0) <= 80 and coalesce(char_length(forum_reason), 0) <= 500
    and (forum_basis is null or forum_basis = 'domicile' or char_length(btrim(coalesce(forum_reason, ''))) >= 8)),
  add constraint lawsuits_opponent check (
    coalesce(char_length(opponent_name), 0) <= 200
    and (opponent_doc is null or opponent_doc ~ '^([0-9]{11}|[0-9]{14})$')
    and coalesce(char_length(subject), 0) <= 300),
  add constraint lawsuits_family check (family is null or family in ('single', 'together', 'split')),
  add constraint lawsuits_plan check (plan is null or jsonb_typeof(plan) = 'object');
create index lawsuits_confirmed_by on lawsuits.lawsuits (confirmed_by);

create table lawsuits.claimants (
  lawsuit_id uuid not null,
  org_id uuid not null,
  party_id uuid not null references cases.parties (id) on delete cascade,
  reason text not null,
  priority boolean not null default false,
  claim_cents bigint,
  free_justice boolean not null default false,
  position smallint not null default 0,
  primary key (lawsuit_id, party_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  constraint claimants_reason check (reason in ('adult', 'minor', 'above_ceiling', 'with_family', 'person')),
  constraint claimants_claim check (claim_cents is null or claim_cents > 0)
);
create index claimants_party on lawsuits.claimants (party_id);
create index claimants_org on lawsuits.claimants (org_id);

create table lawsuits.lawyers (
  lawsuit_id uuid not null,
  org_id uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  position smallint not null default 0,
  primary key (lawsuit_id, user_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade
);
create index lawyers_user on lawsuits.lawyers (user_id);
create index lawyers_org on lawsuits.lawyers (org_id);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.planned', 10, 'Planejou o processo de um caso: o tipo, o foro, o tribunal e a comarca.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.minimum_wages', 'reference', null, null, null, null, null, false),
  ('ref.comarcas', 'reference', null, null, null, null, null, false),
  ('lawsuits.claimants', 'exempt', null, 'org_id', null, null, 'Read with its lawsuit, which marks the case.', true),
  ('lawsuits.lawyers', 'exempt', null, 'org_id', null, null, 'Read with its lawsuit, which marks the case.', true);

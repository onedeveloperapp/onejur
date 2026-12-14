-- 0108 · o sistema a unidade e a classe da acao · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The lawsuit as a record (parity TB-016 to TB-020; docs/PLANO.md F6): the court's system the table gives its court and
-- kind, named by OneJur and approved, or not with why, always by a person of the firm (the owner of ONE, 2026-10-27);
-- the unit, when its comarca has only one of its kind; for a case of an area, the class and the subject of the CNJ's
-- tables, proposed by OneJur (protocolo.classe) and confirmed by a lawyer, kept per area, type of case and kind so the
-- next lawsuit of the kind takes them; and when OneJur named who signs, so it never names them again after a person
-- undid it. The package waits for the approval, the opposing party and the class.
--   lawsuits.lawsuits         gains the system and its approval, who gave the unit and the class, the signers named.
--   filing.case_type_filings  the class and subject confirmed for an area, a type of case and a kind of lawsuit.
alter table lawsuits.lawsuits
  add column system text,
  add column system_approved_at timestamptz,
  add column system_approved_by uuid references core.profiles (id) on delete set null,
  add column system_refused_reason text,
  add column unit_by text,
  add column class_by text,
  add column class_confirmed_at timestamptz,
  add column class_confirmed_by uuid references core.profiles (id) on delete set null,
  add column signers_named_at timestamptz,
  add constraint lawsuits_system check (system is null or system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  add constraint lawsuits_by check ((unit_by is null or unit_by in ('platform', 'person'))
    and (class_by is null or class_by in ('platform', 'person'))),
  add constraint lawsuits_refused check (coalesce(char_length(system_refused_reason), 0) <= 500);
create index lawsuits_system_approved_by on lawsuits.lawsuits (system_approved_by);
create index lawsuits_class_confirmed_by on lawsuits.lawsuits (class_confirmed_by);

-- The lawsuits that already had their signers were named by OneJur at their plan.
update lawsuits.lawsuits l set signers_named_at = l.created_at
where exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = l.id);

create table filing.case_type_filings (
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  case_type text not null default '',
  kind text not null,
  class_name text not null,
  subject text not null,
  confirmed_by uuid references core.profiles (id) on delete set null,
  confirmed_at timestamptz not null default now(),
  primary key (org_id, area_id, case_type, kind),
  constraint case_type_filings_kind check (kind in ('juizado', 'comum')),
  constraint case_type_filings_texts check (char_length(btrim(class_name)) between 3 and 80
    and char_length(btrim(subject)) between 3 and 300 and char_length(case_type) <= 80)
);
create index case_type_filings_area on filing.case_type_filings (area_id);
create index case_type_filings_confirmed_by on filing.case_type_filings (confirmed_by);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.system_named', 3, 'Nomeou o sistema do tribunal de um processo pela tabela da plataforma.'),
  ('lawsuits.class_proposed', 5, 'Propôs a classe e o assunto de um processo pelas tabelas do CNJ.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('filing.case_type_filings', 'marks', 'processos', 'org_id', null, null, null, true);

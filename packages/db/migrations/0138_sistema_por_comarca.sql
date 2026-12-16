-- 0138 · sistema-por-comarca · onejur-simuladores · 2026-12-16
-- The court's system by comarca, from the day it changed (parity TB-017, TB-A04; the user, 2026-12-16: the firm of Rio
-- de Janeiro files at the TJRJ for real). A court moves its new lawsuits from one system to another comarca by comarca
-- (the TJRJ's small-claims courts to the eproc: Macaé and Nova Friburgo on 2026-10-29, the Capital on 2026-12-10, the
-- interior by its regional groups in 2027), so the court's row for a kind says the system of the comarcas with no change
-- of their own, and a change of a comarca says its system from its day. A person of the firm may also name the system a
-- lawsuit goes to where OneJur's is not it, and OneJur never names another over theirs.
--   ref.court_system_comarcas  a comarca's system for a kind of lawsuit from a day, with where it was read.
--   lawsuits.lawsuits           gains who named its system (platform or person).
create table ref.court_system_comarcas (
  court text not null,
  kind text not null,
  comarca text not null,
  since date not null,
  system text not null,
  source text,
  read_on date not null,
  confirmed boolean not null default false,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (court, kind, comarca, since),
  foreign key (court, kind) references ref.court_systems (court, kind),
  constraint court_system_comarcas_system check (system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  constraint court_system_comarcas_texts check (char_length(btrim(comarca)) between 2 and 120
    and coalesce(char_length(source), 0) <= 600)
);
create index court_system_comarcas_updated_by on ref.court_system_comarcas (updated_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.court_system_comarcas', 'reference', null, null, null, null, null, false);

alter table lawsuits.lawsuits
  add column system_by text,
  add constraint lawsuits_system_by check (system_by is null or system_by in ('platform', 'person'));

-- Every system named so far was OneJur's: a person only approved or refused it.
update lawsuits.lawsuits set system_by = 'platform' where system is not null;
